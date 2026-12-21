package vn.xnk.master.identity;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.branch.BranchRepository;
import vn.xnk.master.catalog.CurrencyRepository;
import vn.xnk.master.common.CursorSupport;
import vn.xnk.master.common.MasterEventPublisher;
import vn.xnk.master.identity.IdentityDtos.AccessContextView;
import vn.xnk.master.identity.IdentityDtos.ContractValueLimit;
import vn.xnk.master.identity.IdentityDtos.CurrentUser;
import vn.xnk.master.identity.IdentityDtos.ScopeSet;
import vn.xnk.master.identity.IdentityDtos.UserCreate;
import vn.xnk.master.identity.IdentityDtos.UserUpdate;
import vn.xnk.master.identity.IdentityDtos.UserView;
import vn.xnk.master.partner.PartnerRepository;

/**
 * Quản trị người dùng: tạo, sửa, vô hiệu, gán role, gán phạm vi và hạn mức (FR-002, FR-003).
 * Mọi thay đổi quyền hoặc phạm vi phát {@code user.scope_changed} qua outbox trong cùng transaction,
 * để các service xóa đệm AccessContext (R7).
 */
@Service
public class UserService {

    static final String ROLE_DOI_TAC = "DOI_TAC";

    private final UserAccountRepository users;
    private final RoleRepository roles;
    private final UserScopeRepository scopes;
    private final UserLimitRepository limits;
    private final BranchRepository branches;
    private final PartnerRepository partners;
    private final CurrencyRepository currencies;
    private final KeycloakAdminClient keycloak;
    private final MasterEventPublisher events;
    private final AccessContextService access;
    private final AvatarService avatars;

    public UserService(UserAccountRepository users, RoleRepository roles, UserScopeRepository scopes,
            UserLimitRepository limits, BranchRepository branches, PartnerRepository partners,
            CurrencyRepository currencies, KeycloakAdminClient keycloak, MasterEventPublisher events,
            AccessContextService access, AvatarService avatars) {
        this.users = users;
        this.roles = roles;
        this.scopes = scopes;
        this.limits = limits;
        this.branches = branches;
        this.partners = partners;
        this.currencies = currencies;
        this.keycloak = keycloak;
        this.events = events;
        this.access = access;
        this.avatars = avatars;
    }

    @Transactional(readOnly = true)
    public CursorPage<UserView> list(Realm realm, UserStatus status, String q, String cursor, int limit) {
        Specification<UserAccount> spec = CursorSupport.afterCursor(cursor);
        if (realm != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("realm"), realm));
        }
        if (status != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (q != null && !q.isBlank()) {
            String pattern = CursorSupport.likePattern(q);
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("email")), pattern),
                    cb.like(cb.lower(root.get("fullName")), pattern)));
        }
        CursorPage<UserAccount> page = CursorSupport.page(users, spec, limit);
        return new CursorPage<>(page.items().stream().map(this::toView).toList(), page.nextCursor());
    }

    @Transactional(readOnly = true)
    public UserView get(UUID id) {
        return toView(findOrThrow(id));
    }

    @Transactional
    @Audited(action = "user.create", entityType = "User")
    public UserView create(UUID id, UserCreate cmd) {
        UUID partnerId = validatePartnerRealm(cmd.realm(), cmd.partnerId());
        String sub = callKeycloak(() -> keycloak.createAccount(keycloakRealmName(cmd.realm()), cmd.email(), cmd.fullName()));
        UserAccount user = new UserAccount(id, sub, cmd.realm(), cmd.email(), cmd.fullName(),
                locale(cmd.locale()), partnerId);
        users.saveAndFlush(user);
        if (cmd.realm() == Realm.PARTNER) {
            // Realm đối tác chỉ có role DOI_TAC (permissions.md mục 2).
            user.getRoles().add(roles.findAllByCodeIn(List.of(ROLE_DOI_TAC)).stream().findFirst()
                    .orElseThrow(() -> new IllegalStateException("Thiếu role DOI_TAC trong dữ liệu tham chiếu")));
            users.saveAndFlush(user);
        }
        return toView(user);
    }

    @Transactional
    @Audited(action = "user.update", entityType = "User")
    public UserView update(UUID id, long expectedVersion, UserUpdate cmd) {
        UserAccount user = findOrThrow(id);
        checkVersion(user, expectedVersion);
        if (cmd.fullName() != null) {
            user.setFullName(cmd.fullName());
        }
        if (cmd.locale() != null) {
            user.setLocale(cmd.locale());
        }
        boolean statusChanged = cmd.status() != null && cmd.status() != user.getStatus();
        if (statusChanged) {
            user.setStatus(cmd.status());
        }
        users.saveAndFlush(user);
        if (statusChanged) {
            publishScopeChanged(user);
        }
        return toView(user);
    }

    @Transactional
    @Audited(action = "user.roles.set", entityType = "User")
    public void setRoles(UUID id, List<String> roleCodes) {
        UserAccount user = findOrThrow(id);
        Set<String> codes = new LinkedHashSet<>(roleCodes);
        List<Role> found = roles.findAllByCodeIn(codes);
        Set<String> foundCodes = new LinkedHashSet<>();
        found.forEach(r -> foundCodes.add(r.getCode()));
        List<String> unknown = codes.stream().filter(c -> !foundCodes.contains(c)).toList();
        if (!unknown.isEmpty()) {
            throw invalid("roles", "Role không tồn tại: " + String.join(", ", unknown));
        }
        for (Role role : found) {
            if (role.getRealm() != user.getRealm()) {
                throw invalid("roles", "Role " + role.getCode() + " không dành cho realm " + user.getRealm());
            }
        }
        if (user.getRealm() == Realm.PARTNER && !foundCodes.stream().allMatch(ROLE_DOI_TAC::equals)) {
            throw invalid("roles", "Tài khoản đối tác chỉ được có role DOI_TAC");
        }
        user.getRoles().clear();
        user.getRoles().addAll(found);
        users.saveAndFlush(user);
        publishScopeChanged(user);
    }

    @Transactional
    @Audited(action = "user.scopes.set", entityType = "User")
    public void setScopes(UUID id, ScopeSet cmd) {
        UserAccount user = findOrThrow(id);
        Set<UUID> branchIds = new LinkedHashSet<>(cmd.branchIds());
        Set<UUID> partnerIds = new LinkedHashSet<>(cmd.partnerIds());
        Set<String> currencyCodes = new LinkedHashSet<>();
        cmd.currencies().forEach(c -> currencyCodes.add(normalizeCurrency(c)));

        if (user.getRealm() == Realm.PARTNER) {
            if (!branchIds.isEmpty()) {
                throw invalid("branchIds", "Tài khoản đối tác không có phạm vi chi nhánh");
            }
            if (!cmd.contractValueLimits().isEmpty()) {
                throw invalid("contractValueLimits", "Tài khoản đối tác không có hạn mức hợp đồng");
            }
            if (partnerIds.isEmpty()) {
                partnerIds.add(user.getPartnerId());
            }
            for (UUID partnerId : partnerIds) {
                if (!partnerId.equals(user.getPartnerId())) {
                    throw new ApiException(ErrorCode.SCOPE_PARTNER_DENIED,
                            "Đối tác ngoài phạm vi của tài khoản đối tác")
                            .withFieldError("partnerIds", "Chỉ được phép đối tác của chính mình");
                }
            }
        } else {
            for (UUID branchId : branchIds) {
                if (!branches.existsById(branchId)) {
                    throw invalid("branchIds", "Chi nhánh không tồn tại: " + branchId);
                }
            }
            for (UUID partnerId : partnerIds) {
                if (!partners.existsById(partnerId)) {
                    throw invalid("partnerIds", "Đối tác không tồn tại: " + partnerId);
                }
            }
        }
        for (String code : currencyCodes) {
            if (!currencies.existsById(code)) {
                throw invalid("currencies", "Đồng tiền không tồn tại: " + code);
            }
        }
        Map<String, BigDecimal> limitByCurrency = new LinkedHashMap<>();
        for (ContractValueLimit limit : cmd.contractValueLimits()) {
            String code = normalizeCurrency(limit.currency());
            if (!currencies.existsById(code)) {
                throw invalid("contractValueLimits", "Đồng tiền không tồn tại: " + code);
            }
            limitByCurrency.put(code, limit.maxContractValue());
        }

        // Xóa rồi flush trước khi ghi lại: tránh vi phạm ràng buộc duy nhất khi giữ nguyên một giá trị.
        scopes.deleteAll(scopes.findByUser(user));
        limits.deleteAll(limits.findByUser(user));
        scopes.flush();
        limits.flush();

        List<UserScope> rows = new ArrayList<>();
        branchIds.forEach(b -> rows.add(new UserScope(Ids.newUuidV7(), user, ScopeType.BRANCH, b.toString())));
        partnerIds.forEach(p -> rows.add(new UserScope(Ids.newUuidV7(), user, ScopeType.PARTNER, p.toString())));
        currencyCodes.forEach(c -> rows.add(new UserScope(Ids.newUuidV7(), user, ScopeType.CURRENCY, c)));
        scopes.saveAll(rows);
        List<UserLimit> limitRows = new ArrayList<>();
        limitByCurrency.forEach((c, max) -> limitRows.add(new UserLimit(Ids.newUuidV7(), user, c, max)));
        limits.saveAll(limitRows);
        publishScopeChanged(user);
    }

    @Transactional(readOnly = true)
    public CurrentUser currentUser(String keycloakSub) {
        UserAccount user = access.findActiveBySub(keycloakSub)
                .orElseThrow(() -> new ApiException(ErrorCode.ACCESS_DENIED,
                        "Tài khoản không tồn tại hoặc đã bị vô hiệu"));
        AccessContext ctx = access.build(user);
        return new CurrentUser(user.getId(), user.getFullName(), user.getRealm(), user.getLocale(),
                user.getPartnerId(), roleCodes(user), List.copyOf(ctx.permissions()), scopeSet(ctx),
                avatars.updatedAt(user.getId()));
    }

    /** Dữ liệu cho service khác (R7). Trả rỗng khi tài khoản không tồn tại, bị vô hiệu, hoặc khác realm. */
    @Transactional(readOnly = true)
    public Optional<AccessContextView> internalAccessContext(String keycloakSub, Realm realm) {
        return access.findActiveBySub(keycloakSub)
                .filter(u -> realm == null || u.getRealm() == realm)
                .map(user -> {
                    AccessContext ctx = access.build(user);
                    return new AccessContextView(user.getId(), user.getFullName(), user.getRealm(), user.getLocale(),
                            user.getPartnerId(), roleCodes(user), List.copyOf(ctx.permissions()), scopeSet(ctx),
                            Instant.now(), user.getId(), user.getKeycloakSub(), ctx.branchIds(), ctx.partnerIds(),
                            ctx.currencies(), ctx.valueLimits());
                });
    }

    public UserAccount findOrThrow(UUID id) {
        return users.findById(id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy người dùng"));
    }

    public UserView toView(UserAccount user) {
        return new UserView(user.getId(), user.getKeycloakSub(), user.getRealm(), user.getEmail(),
                user.getFullName(), user.getLocale(), user.getStatus(), user.getPartnerId(), roleCodes(user),
                currentScopes(user), user.getVersion());
    }

    /** Phạm vi hiện có của người dùng, để màn quản trị hiển thị và lưu đúng (thay toàn bộ khi lưu). */
    private ScopeSet currentScopes(UserAccount user) {
        Set<UUID> branchIds = new LinkedHashSet<>();
        Set<UUID> partnerIds = new LinkedHashSet<>();
        Set<String> currencyCodes = new LinkedHashSet<>();
        for (UserScope row : scopes.findByUser(user)) {
            switch (row.getScopeType()) {
                case BRANCH -> branchIds.add(UUID.fromString(row.getScopeValue()));
                case PARTNER -> partnerIds.add(UUID.fromString(row.getScopeValue()));
                case CURRENCY -> currencyCodes.add(row.getScopeValue());
            }
        }
        List<ContractValueLimit> limitViews = limits.findByUser(user).stream()
                .map(l -> new ContractValueLimit(l.getCurrency(), l.getMaxContractValue()))
                .toList();
        return new ScopeSet(List.copyOf(branchIds), List.copyOf(partnerIds), List.copyOf(currencyCodes), limitViews);
    }

    static ScopeSet scopeSet(AccessContext ctx) {
        List<ContractValueLimit> limits = ctx.valueLimits().entrySet().stream()
                .map(e -> new ContractValueLimit(e.getKey(), e.getValue()))
                .toList();
        return new ScopeSet(List.copyOf(ctx.branchIds()), List.copyOf(ctx.partnerIds()),
                List.copyOf(ctx.currencies()), limits);
    }

    private void publishScopeChanged(UserAccount user) {
        events.publish("user.scope_changed", "User", user.getId(), Map.of(
                "userId", user.getId().toString(),
                "keycloakSub", user.getKeycloakSub(),
                "email", user.getEmail() == null ? "" : user.getEmail(),
                "locale", user.getLocale() == null ? "vi" : user.getLocale()));
    }

    /** Tên realm thật trong Keycloak (R6): khác với tên enum {@link Realm}. */
    public static String keycloakRealmName(Realm realm) {
        return switch (realm) {
            case INTERNAL -> "xnk-internal";
            case PARTNER -> "xnk-partner";
        };
    }

    private UUID validatePartnerRealm(Realm realm, UUID partnerId) {
        if (realm == Realm.PARTNER) {
            if (partnerId == null) {
                throw invalid("partnerId", "Bắt buộc khi realm là PARTNER");
            }
            if (!partners.existsById(partnerId)) {
                throw invalid("partnerId", "Đối tác không tồn tại");
            }
            return partnerId;
        }
        if (partnerId != null) {
            throw invalid("partnerId", "Không được gán cho tài khoản nội bộ");
        }
        return null;
    }

    private static void checkVersion(UserAccount user, long expectedVersion) {
        if (user.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
    }

    private static List<String> roleCodes(UserAccount user) {
        return user.getRoles().stream().map(Role::getCode).sorted().toList();
    }

    private static String locale(String requested) {
        return requested == null ? "vi" : requested;
    }

    private static String normalizeCurrency(String code) {
        return code.trim().toUpperCase(Locale.ROOT);
    }

    static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }

    private static <T> T callKeycloak(Supplier<T> call) {
        try {
            return call.get();
        } catch (RestClientException ex) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Keycloak không phản hồi, vui lòng thử lại");
        }
    }
}
