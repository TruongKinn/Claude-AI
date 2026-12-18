package vn.xnk.master.identity;

import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.Realm;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.partner.PartnerRepository;

/**
 * Mời người dùng cổng cho một đối tác (FR-024, R6). Tài khoản được tạo trong realm {@code xnk-partner}, chỉ có role
 * DOI_TAC, và phạm vi là đúng {@code user_account.partner_id} (xem {@link AccessContextService#build}). Keycloak gửi
 * email đặt mật khẩu; backend không nhận hay lưu mật khẩu.
 */
@Service
public class PartnerAccountService {

    static final String PARTNER_REALM = "xnk-partner";
    static final String ROLE_DOI_TAC = "DOI_TAC";

    private final UserAccountRepository users;
    private final RoleRepository roles;
    private final PartnerRepository partners;
    private final KeycloakAdminClient keycloak;

    public PartnerAccountService(UserAccountRepository users, RoleRepository roles, PartnerRepository partners,
            KeycloakAdminClient keycloak) {
        this.users = users;
        this.roles = roles;
        this.partners = partners;
        this.keycloak = keycloak;
    }

    /**
     * Tạo tài khoản cổng cho đối tác và gửi email mời. Trả về id của tài khoản trong master. Đối tác không tồn tại thì
     * từ chối trước khi gọi Keycloak, để không tạo tài khoản mồ côi.
     */
    @Transactional
    @Audited(action = "partner.account.invite", entityType = "User")
    public UUID invite(UUID id, UUID partnerId, String email, String fullName, String locale) {
        if (partnerId == null || !partners.existsById(partnerId)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("partnerId", "Đối tác không tồn tại");
        }
        String sub = callKeycloak(() -> keycloak.createAccount(PARTNER_REALM, email, fullName));
        UserAccount user = new UserAccount(id, sub, Realm.PARTNER, email, fullName,
                locale == null ? "en" : locale, partnerId);
        users.saveAndFlush(user);
        user.getRoles().add(roles.findAllByCodeIn(List.of(ROLE_DOI_TAC)).stream().findFirst()
                .orElseThrow(() -> new IllegalStateException("Thiếu role DOI_TAC trong dữ liệu tham chiếu")));
        users.saveAndFlush(user);
        return user.getId();
    }

    private static <T> T callKeycloak(Supplier<T> call) {
        try {
            return call.get();
        } catch (RestClientException ex) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Keycloak không phản hồi, vui lòng thử lại");
        }
    }
}
