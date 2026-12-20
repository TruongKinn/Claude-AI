package vn.xnk.master.seed;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.master.branch.Branch;
import vn.xnk.master.branch.BranchRepository;
import vn.xnk.master.common.ActiveStatus;
import vn.xnk.master.identity.KeycloakAdminClient;
import vn.xnk.master.identity.Role;
import vn.xnk.master.identity.RoleRepository;
import vn.xnk.master.identity.ScopeType;
import vn.xnk.master.identity.UserAccount;
import vn.xnk.master.identity.UserAccountRepository;
import vn.xnk.master.identity.UserLimit;
import vn.xnk.master.identity.UserLimitRepository;
import vn.xnk.master.identity.UserScope;
import vn.xnk.master.identity.UserScopeRepository;
import vn.xnk.master.partner.Partner;
import vn.xnk.master.partner.PartnerRepository;
import vn.xnk.master.partner.PartnerType;

/**
 * Dữ liệu mẫu (profile {@code seed}): chi nhánh HN và HCM, đối tác A và B, người dùng mẫu ở realm nội bộ và
 * realm đối tác (quickstart mục 3). Chạy lại an toàn (idempotent).
 *
 * <p>Mật khẩu chỉ đi từ biến môi trường {@code SEED_USER_PASSWORD} sang Keycloak; không ghi vào DB, log hay
 * tệp nào. Runner không in gì ra console.
 */
@Component
@Profile("seed")
public class SeedRunner implements ApplicationRunner {

    private static final String EMAIL_DOMAIN = "@xnk.example";

    private static final List<SeedUser> USERS = List.of(
            new SeedUser("kd.hn", Realm.INTERNAL, "Kinh doanh Hà Nội", "NV_KINH_DOANH", List.of("HN"), null,
                    List.of("DT-A"), List.of("USD", "EUR"), Map.of()),
            new SeedUser("ct.hn", Realm.INTERNAL, "Chứng từ Hà Nội", "NV_CHUNG_TU", List.of("HN"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("tk.hn", Realm.INTERNAL, "Thủ kho Hà Nội", "THU_KHO", List.of("HN"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("kd.hcm", Realm.INTERNAL, "Kinh doanh TP.HCM", "NV_KINH_DOANH", List.of("HCM"), null,
                    List.of("DT-B"), List.of("JPY"), Map.of()),
            new SeedUser("ct.hcm", Realm.INTERNAL, "Chứng từ TP.HCM", "NV_CHUNG_TU", List.of("HCM"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("tk.hcm", Realm.INTERNAL, "Thủ kho TP.HCM", "THU_KHO", List.of("HCM"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("lg.hn", Realm.INTERNAL, "Logistics Hà Nội", "LOGISTICS", List.of("HN"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("kt.hn", Realm.INTERNAL, "Kế toán", "KE_TOAN", List.of("HN", "HCM"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("hq.hn", Realm.INTERNAL, "Hải quan xem", "HAI_QUAN_XEM", List.of("HN"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("gd.hn", Realm.INTERNAL, "Giám đốc XNK", "GIAM_DOC_XNK", List.of("HN", "HCM"), null,
                    List.of(), List.of(), Map.of("USD", new BigDecimal("500000.0000"))),
            new SeedUser("qt.hn", Realm.INTERNAL, "Quản trị", "QUAN_TRI", List.of("HN", "HCM"), null,
                    List.of(), List.of(), Map.of()),
            new SeedUser("a.partner", Realm.PARTNER, "Đối tác A", "DOI_TAC", List.of(), "DT-A",
                    List.of(), List.of(), Map.of()));

    private final BranchRepository branches;
    private final PartnerRepository partners;
    private final RoleRepository roles;
    private final UserAccountRepository users;
    private final UserScopeRepository scopes;
    private final UserLimitRepository limits;
    private final KeycloakAdminClient keycloak;
    private final TransactionTemplate tx;
    private final String password;

    public SeedRunner(BranchRepository branches, PartnerRepository partners, RoleRepository roles,
            UserAccountRepository users, UserScopeRepository scopes, UserLimitRepository limits,
            KeycloakAdminClient keycloak, PlatformTransactionManager transactionManager,
            @Value("${xnk.seed.user-password}") String password) {
        this.branches = branches;
        this.partners = partners;
        this.roles = roles;
        this.users = users;
        this.scopes = scopes;
        this.limits = limits;
        this.keycloak = keycloak;
        this.tx = new TransactionTemplate(transactionManager);
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        tx.executeWithoutResult(status -> {
            seedBranch("HN", "Chi nhánh Hà Nội");
            seedBranch("HCM", "Chi nhánh TP. Hồ Chí Minh");
            seedPartner("DT-A", "Đối tác A", "CN", PartnerType.SUPPLIER, "USD");
            seedPartner("DT-B", "Đối tác B", "JP", PartnerType.CUSTOMER, "JPY");
        });
        for (SeedUser user : USERS) {
            tx.executeWithoutResult(status -> seedUser(user));
        }
    }

    private void seedBranch(String code, String name) {
        if (branches.existsByCode(code)) {
            return;
        }
        branches.save(new Branch(Ids.newUuidV7(), code, name, "Asia/Ho_Chi_Minh", ActiveStatus.ACTIVE));
    }

    private void seedPartner(String code, String name, String country, PartnerType type, String currency) {
        if (partners.existsByCode(code)) {
            return;
        }
        Partner partner = new Partner(Ids.newUuidV7(), code, name, country, type);
        partner.update(name, country, type, null, currency);
        partners.save(partner);
    }

    private void seedUser(SeedUser seed) {
        String email = seed.login() + EMAIL_DOMAIN;
        // Tạo tài khoản Keycloak nếu chưa có; mật khẩu chỉ đi tới Keycloak.
        String sub = keycloak.findSubByUsername(vn.xnk.master.identity.UserService.keycloakRealmName(seed.realm()), seed.login())
                .orElseGet(() -> keycloak.createAccountWithPassword(vn.xnk.master.identity.UserService.keycloakRealmName(seed.realm()), seed.login(), email,
                        seed.fullName(), password));
        if (users.findByKeycloakSub(sub).isPresent()) {
            return;
        }
        UUID partnerId = seed.accountPartnerCode() == null ? null : partnerIdByCode(seed.accountPartnerCode());
        UserAccount user = new UserAccount(Ids.newUuidV7(), sub, seed.realm(), email, seed.fullName(), "vi",
                partnerId);
        Role role = roles.findAllByCodeIn(List.of(seed.roleCode())).stream().findFirst()
                .orElseThrow(() -> new IllegalStateException("Thiếu role mẫu " + seed.roleCode()));
        // Thêm role trước khi lưu: sau save() thực thể đã tách khỏi phiên, thay đổi muộn sẽ không được ghi.
        user.getRoles().add(role);
        users.save(user);
        for (String branchCode : seed.branchCodes()) {
            Branch branch = branches.findAll().stream().filter(b -> b.getCode().equals(branchCode)).findFirst()
                    .orElseThrow(() -> new IllegalStateException("Thiếu chi nhánh mẫu " + branchCode));
            scopes.save(new UserScope(Ids.newUuidV7(), user, ScopeType.BRANCH, branch.getId().toString()));
        }
        for (String partnerCode : seed.partnerScopeCodes()) {
            scopes.save(new UserScope(Ids.newUuidV7(), user, ScopeType.PARTNER, partnerIdByCode(partnerCode).toString()));
        }
        for (String currency : seed.currencies()) {
            scopes.save(new UserScope(Ids.newUuidV7(), user, ScopeType.CURRENCY, currency));
        }
        seed.limits().forEach((currency, max) ->
                limits.save(new UserLimit(Ids.newUuidV7(), user, currency, max)));
    }

    private UUID partnerIdByCode(String code) {
        return partners.findAll().stream()
                .filter(p -> p.getCode().equals(code))
                .map(Partner::getId)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Thiếu đối tác mẫu " + code));
    }

    /** accountPartnerCode chỉ có ở realm đối tác; partnerScopeCodes là phạm vi đối tác của người nội bộ. */
    record SeedUser(String login, Realm realm, String fullName, String roleCode, List<String> branchCodes,
            String accountPartnerCode, List<String> partnerScopeCodes, List<String> currencies,
            Map<String, BigDecimal> limits) {
    }
}
