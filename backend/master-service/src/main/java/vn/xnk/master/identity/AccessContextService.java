package vn.xnk.master.identity;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;

/**
 * Dựng {@link AccessContext} từ dữ liệu của master (R7). Đây là nguồn duy nhất của quyền và phạm vi;
 * JWT chỉ mang {@code sub}. Tài khoản bị vô hiệu thì không có ngữ cảnh.
 */
@Service
public class AccessContextService {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final UserAccountRepository users;
    private final UserScopeRepository scopes;
    private final UserLimitRepository limits;
    private final PermissionRepository permissions;

    public AccessContextService(UserAccountRepository users, UserScopeRepository scopes, UserLimitRepository limits,
            PermissionRepository permissions) {
        this.users = users;
        this.scopes = scopes;
        this.limits = limits;
        this.permissions = permissions;
    }

    @Transactional(readOnly = true)
    public Optional<UserAccount> findActiveBySub(String keycloakSub) {
        return users.findByKeycloakSub(keycloakSub).filter(u -> u.getStatus() == UserStatus.ACTIVE);
    }

    @Transactional(readOnly = true)
    public Optional<AccessContext> accessContextBySub(String keycloakSub) {
        return findActiveBySub(keycloakSub).map(this::build);
    }

    /**
     * Quy tắc (permissions.md mục 4): đối tác chỉ có đúng {@code partner_id} của mình; phạm vi hết hạn
     * (valid_to trước hôm nay) không được tính.
     */
    @Transactional(readOnly = true)
    public AccessContext build(UserAccount user) {
        Set<String> granted = new LinkedHashSet<>();
        for (Role role : user.getRoles()) {
            for (Permission permission : role.getPermissions()) {
                granted.add(permission.getCode());
            }
        }
        for (Permission permission : permissions.findByImplicitTrue()) {
            granted.add(permission.getCode());
        }

        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        Set<UUID> branchIds = new LinkedHashSet<>();
        Set<UUID> partnerIds = new LinkedHashSet<>();
        Set<String> currencies = new LinkedHashSet<>();
        for (UserScope scope : scopes.findByUser(user)) {
            if (!isWithinWindow(scope, today)) {
                continue;
            }
            switch (scope.getScopeType()) {
                case BRANCH -> branchIds.add(UUID.fromString(scope.getScopeValue()));
                case PARTNER -> partnerIds.add(UUID.fromString(scope.getScopeValue()));
                case CURRENCY -> currencies.add(scope.getScopeValue());
            }
        }
        if (user.getRealm() == Realm.PARTNER) {
            partnerIds.clear();
            partnerIds.add(user.getPartnerId());
        }

        Map<String, BigDecimal> valueLimits = new LinkedHashMap<>();
        for (UserLimit limit : limits.findByUser(user)) {
            valueLimits.put(limit.getCurrency(), limit.getMaxContractValue());
        }
        return new AccessContext(user.getId(), user.getKeycloakSub(), user.getRealm(), granted, branchIds,
                partnerIds, currencies, valueLimits);
    }

    static boolean isWithinWindow(UserScope scope, LocalDate today) {
        boolean started = scope.getValidFrom() == null || !scope.getValidFrom().isAfter(today);
        boolean notEnded = scope.getValidTo() == null || !scope.getValidTo().isBefore(today);
        return started && notEnded;
    }
}
