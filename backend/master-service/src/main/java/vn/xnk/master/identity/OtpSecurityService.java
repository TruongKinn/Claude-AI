package vn.xnk.master.identity;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.identity.OtpSecurityDtos.OtpSecurityStatus;
import vn.xnk.master.identity.OtpSecurityDtos.RealmStatus;

/**
 * Bật/tắt OTP cho realm nội bộ và đối tác qua Keycloak Admin API. Hai thành phần được đặt đồng bộ:
 * bước {@value #OTP_PROVIDER_ID} trong luồng trình duyệt của realm (REQUIRED / DISABLED) và required action
 * {@value #TOTP_ACTION} (enabled và defaultAction).
 *
 * <p>Bước OTP được tìm theo luồng trình duyệt thật của từng realm (realm đối tác dùng luồng khác), đi qua các luồng
 * con. Cập nhật theo thứ tự realm; nếu một realm lỗi, các realm đã đổi trước đó được khôi phục đúng giá trị cũ, và
 * lỗi trả về nêu realm bị lỗi (và realm nào không khôi phục được). Trạng thái không lưu trong DB: GET luôn đọc từ
 * Keycloak.
 */
@Service
public class OtpSecurityService {

    private static final Logger log = LoggerFactory.getLogger(OtpSecurityService.class);

    static final List<String> REALMS = List.of("xnk-internal", "xnk-partner");
    static final String OTP_PROVIDER_ID = "auth-otp-form";
    static final String TOTP_ACTION = "CONFIGURE_TOTP";
    static final String REQUIRED = "REQUIRED";
    static final String DISABLED = "DISABLED";
    private static final int MAX_FLOW_DEPTH = 5;

    private final KeycloakAdminClient keycloak;
    private final OtpSecurityAuditRecorder audit;

    public OtpSecurityService(KeycloakAdminClient keycloak, OtpSecurityAuditRecorder audit) {
        this.keycloak = keycloak;
        this.audit = audit;
    }

    /** Trạng thái thật của mọi realm, đọc từ Keycloak. */
    public OtpSecurityStatus status() {
        return toStatus(readAll());
    }

    /**
     * Bật hoặc tắt OTP ở mọi realm. Trả về trạng thái sau khi cập nhật (đọc lại từ Keycloak).
     *
     * @param actor      người thực hiện, ghi vào nhật ký kiểm toán
     * @param actorLabel mã người dùng để ghi log ứng dụng
     */
    public OtpSecurityStatus update(boolean enabled, EventEnvelope.Actor actor, String actorLabel) {
        Map<String, RealmOtpState> before = readAll();
        List<String> applied = new ArrayList<>();
        for (String realm : REALMS) {
            try {
                apply(before.get(realm), enabled);
                applied.add(realm);
            } catch (RestClientException | IllegalStateException ex) {
                log.error("Không cập nhật OTP ở realm {}: {}", realm, ex.getMessage());
                List<String> notRestored = rollback(applied, before);
                String detail = "Keycloak không cập nhật được realm " + realm + ". Các realm đã đổi trước đó "
                        + (notRestored.isEmpty()
                        ? "đã được hoàn tác."
                        : "KHÔNG hoàn tác được ở: " + String.join(", ", notRestored)
                        + ". Cần kiểm tra thủ công trên Keycloak.");
                throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, detail);
            }
        }
        OtpSecurityStatus after = toStatus(readAll());
        audit.record(actor, summary(before), summary(after));
        log.info("Đã {} OTP ở realm {} bởi người dùng {}", enabled ? "bật" : "tắt", REALMS, actorLabel);
        return after;
    }

    private Map<String, RealmOtpState> readAll() {
        Map<String, RealmOtpState> states = new LinkedHashMap<>();
        try {
            for (String realm : REALMS) {
                states.put(realm, read(realm));
            }
        } catch (RestClientException | IllegalStateException ex) {
            log.error("Không đọc được trạng thái OTP từ Keycloak: {}", ex.getMessage());
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE,
                    "Không đọc được cấu hình OTP từ Keycloak. Kiểm tra Keycloak đang chạy và tài khoản dịch vụ.");
        }
        return states;
    }

    private RealmOtpState read(String realm) {
        String browserFlow = keycloak.getBrowserFlowAlias(realm);
        OtpLocation otp = findOtp(realm, browserFlow, 0);
        if (otp == null) {
            throw new IllegalStateException("Realm " + realm + " không có bước " + OTP_PROVIDER_ID
                    + " trong luồng " + browserFlow);
        }
        return new RealmOtpState(realm, otp, keycloak.getRequiredAction(realm, TOTP_ACTION));
    }

    /** Tìm bước OTP trong luồng: kiểm tra các bước trực tiếp trước, rồi đi vào các luồng con. */
    private OtpLocation findOtp(String realm, String flowAlias, int depth) {
        if (depth > MAX_FLOW_DEPTH) {
            return null;
        }
        List<Map<String, Object>> executions = keycloak.getFlowExecutions(realm, flowAlias);
        for (Map<String, Object> execution : executions) {
            if (OTP_PROVIDER_ID.equals(execution.get("providerId"))) {
                return new OtpLocation(flowAlias, execution);
            }
        }
        for (Map<String, Object> execution : executions) {
            if (Boolean.TRUE.equals(execution.get("authenticationFlow")) && execution.get("displayName") != null) {
                OtpLocation found = findOtp(realm, String.valueOf(execution.get("displayName")), depth + 1);
                if (found != null) {
                    return found;
                }
            }
        }
        return null;
    }

    private void apply(RealmOtpState current, boolean enabled) {
        Map<String, Object> execution = new LinkedHashMap<>(current.otp().execution());
        execution.put("requirement", enabled ? REQUIRED : DISABLED);
        keycloak.updateFlowExecution(current.realm(), current.otp().flowAlias(), execution);

        Map<String, Object> action = new LinkedHashMap<>(current.action());
        action.put("enabled", enabled);
        action.put("defaultAction", enabled);
        keycloak.updateRequiredAction(current.realm(), TOTP_ACTION, action);
    }

    /** Khôi phục nguyên trạng các realm đã áp dụng. Trả về danh sách realm không khôi phục được. */
    private List<String> rollback(List<String> applied, Map<String, RealmOtpState> before) {
        List<String> failed = new ArrayList<>();
        for (String realm : applied) {
            RealmOtpState original = before.get(realm);
            try {
                keycloak.updateFlowExecution(realm, original.otp().flowAlias(), original.otp().execution());
                keycloak.updateRequiredAction(realm, TOTP_ACTION, original.action());
            } catch (RestClientException | IllegalStateException ex) {
                log.error("Không khôi phục được OTP ở realm {}: {}", realm, ex.getMessage());
                failed.add(realm);
            }
        }
        return failed;
    }

    private static Map<String, Object> summary(Map<String, RealmOtpState> states) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (RealmOtpState state : states.values()) {
            out.put(state.realm(), Map.of(
                    "otpRequirement", String.valueOf(state.otp().execution().get("requirement")),
                    "requiredActionEnabled", Boolean.TRUE.equals(state.action().get("enabled")),
                    "defaultAction", Boolean.TRUE.equals(state.action().get("defaultAction"))));
        }
        return out;
    }

    private static Map<String, Object> summary(OtpSecurityStatus status) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (RealmStatus realm : status.realms()) {
            out.put(realm.realm(), Map.of(
                    "otpRequirement", realm.otpRequirement(),
                    "requiredActionEnabled", realm.requiredActionEnabled(),
                    "defaultAction", realm.defaultAction()));
        }
        return out;
    }

    /**
     * Một realm được coi là BẬT khi bước OTP REQUIRED và required action bật đủ; TẮT khi bước OTP DISABLED và
     * required action tắt đủ. Mọi trường hợp khác là chưa đồng bộ (ví dụ bước OTP còn bật nhưng action đã tắt).
     */
    private static OtpSecurityStatus toStatus(Map<String, RealmOtpState> states) {
        List<RealmStatus> realms = new ArrayList<>();
        boolean allOn = true;
        Boolean firstOn = null;
        boolean consistent = true;
        for (RealmOtpState state : states.values()) {
            String requirement = String.valueOf(state.otp().execution().get("requirement"));
            boolean actionEnabled = Boolean.TRUE.equals(state.action().get("enabled"));
            boolean defaultAction = Boolean.TRUE.equals(state.action().get("defaultAction"));
            realms.add(new RealmStatus(state.realm(), requirement, actionEnabled, defaultAction));

            boolean fullyOn = REQUIRED.equals(requirement) && actionEnabled && defaultAction;
            boolean fullyOff = DISABLED.equals(requirement) && !actionEnabled && !defaultAction;
            allOn &= fullyOn;
            if (!fullyOn && !fullyOff) {
                consistent = false;
            }
            if (firstOn == null) {
                firstOn = fullyOn;
            } else if (firstOn != fullyOn) {
                consistent = false;
            }
        }
        return new OtpSecurityStatus(allOn && consistent, consistent, List.copyOf(realms));
    }

    /** Vị trí bước OTP: luồng chứa nó (alias) và bản đầy đủ của bước để cập nhật hoặc khôi phục. */
    record OtpLocation(String flowAlias, Map<String, Object> execution) {
    }

    /** Trạng thái thật của một realm, giữ nguyên bản đầy đủ để khôi phục. */
    record RealmOtpState(String realm, OtpLocation otp, Map<String, Object> action) {
    }
}
