package vn.xnk.master.identity;

import jakarta.validation.constraints.NotNull;
import java.util.List;

/** DTO của công tắc xác thực hai lớp (OTP) cho quản trị viên. */
public final class OtpSecurityDtos {

    private OtpSecurityDtos() {
    }

    /**
     * Trạng thái thật đọc từ Keycloak.
     *
     * @param enabled    true khi mọi realm đều bật đủ: bước OTP REQUIRED, required action CONFIGURE_TOTP enabled và defaultAction
     * @param consistent false khi các realm đang khác nhau (cần bật/tắt lại để đồng bộ)
     * @param realms     trạng thái từng realm
     */
    public record OtpSecurityStatus(boolean enabled, boolean consistent, List<RealmStatus> realms) {
    }

    public record RealmStatus(String realm, String otpRequirement, boolean requiredActionEnabled,
            boolean defaultAction) {
    }

    public record OtpSecurityUpdate(@NotNull Boolean enabled) {
    }
}
