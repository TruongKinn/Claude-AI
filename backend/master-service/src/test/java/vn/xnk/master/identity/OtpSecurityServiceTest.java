package vn.xnk.master.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.config.MasterProperties;
import vn.xnk.master.identity.OtpSecurityDtos.OtpSecurityStatus;

class OtpSecurityServiceTest {

    private static final List<String> REALMS = List.of("xnk-internal", "xnk-partner");
    private static final UUID ACTOR_ID = UUID.fromString("0190a000-0000-7000-8000-000000000001");

    private FakeKeycloak keycloak;
    private OtpSecurityAuditRecorder audit;
    private OtpSecurityService service;

    @BeforeEach
    void setUp() {
        keycloak = new FakeKeycloak();
        audit = mock(OtpSecurityAuditRecorder.class);
        service = new OtpSecurityService(keycloak, audit);
    }

    @Test
    void statusReadsRequirementAndRequiredActionFromKeycloakInEachRealmsOwnFlow() {
        keycloak.setOtp(true);

        OtpSecurityStatus status = service.status();

        assertThat(status.enabled()).isTrue();
        assertThat(status.consistent()).isTrue();
        assertThat(status.realms()).extracting(r -> r.realm()).containsExactlyElementsOf(REALMS);
        assertThat(status.realms()).allSatisfy(r -> {
            assertThat(r.otpRequirement()).isEqualTo("REQUIRED");
            assertThat(r.requiredActionEnabled()).isTrue();
            assertThat(r.defaultAction()).isTrue();
        });
    }

    @Test
    void disablingTurnsOffOtpStepAndRequiredActionInBothRealmsAndAudits() {
        keycloak.setOtp(true);

        OtpSecurityStatus after = service.update(false, actor(), ACTOR_ID.toString());

        assertThat(after.enabled()).isFalse();
        assertThat(after.consistent()).isTrue();
        for (String realm : REALMS) {
            assertThat(keycloak.requirement(realm)).isEqualTo("DISABLED");
            assertThat(keycloak.action(realm)).containsEntry("enabled", false).containsEntry("defaultAction", false);
        }
        verify(audit).record(any(), anyMap(), anyMap());
    }

    @Test
    void enablingTurnsOnOtpStepAndRequiredActionInBothRealms() {
        keycloak.setOtp(false);

        OtpSecurityStatus after = service.update(true, actor(), ACTOR_ID.toString());

        assertThat(after.enabled()).isTrue();
        for (String realm : REALMS) {
            assertThat(keycloak.requirement(realm)).isEqualTo("REQUIRED");
            assertThat(keycloak.action(realm)).containsEntry("enabled", true).containsEntry("defaultAction", true);
        }
    }

    @Test
    void failureInSecondRealmRestoresFirstRealmAndNamesTheFailedRealm() {
        keycloak.setOtp(true);
        keycloak.failUpdatesFor.add("xnk-partner");

        assertThatThrownBy(() -> service.update(false, actor(), ACTOR_ID.toString()))
                .isInstanceOfSatisfying(ApiException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE);
                    assertThat(ex.getMessage()).contains("xnk-partner").contains("đã được hoàn tác");
                });

        assertThat(keycloak.requirement("xnk-internal")).isEqualTo("REQUIRED");
        assertThat(keycloak.action("xnk-internal")).containsEntry("enabled", true).containsEntry("defaultAction", true);
        assertThat(keycloak.requirement("xnk-partner")).isEqualTo("REQUIRED");
        verify(audit, never()).record(any(), anyMap(), anyMap());
    }

    @Test
    void reportsRealmsThatCouldNotBeRestored() {
        keycloak.setOtp(true);
        keycloak.failUpdatesFor.add("xnk-partner");
        // Cập nhật nội bộ thứ 1-2 là áp dụng (bước OTP, action); thứ 3 trở đi là khôi phục: cho lỗi ở đó.
        keycloak.failFromUpdate.put("xnk-internal", 3);

        assertThatThrownBy(() -> service.update(false, actor(), ACTOR_ID.toString()))
                .isInstanceOfSatisfying(ApiException.class, ex ->
                        assertThat(ex.getMessage()).contains("KHÔNG hoàn tác được ở: xnk-internal"));
        verify(audit, never()).record(any(), anyMap(), anyMap());
    }

    @Test
    void unreachableKeycloakReturnsClearErrorWithoutChangingAnything() {
        keycloak.setOtp(true);
        keycloak.unreachable = true;

        assertThatThrownBy(() -> service.status())
                .isInstanceOfSatisfying(ApiException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE);
                    assertThat(ex.getMessage()).contains("Keycloak");
                });
        assertThatThrownBy(() -> service.update(false, actor(), ACTOR_ID.toString()))
                .isInstanceOf(ApiException.class);
        verify(audit, never()).record(any(), anyMap(), anyMap());
    }

    @Test
    void partiallyAppliedRealmIsReportedAsNotInSync() {
        keycloak.setOtp(true);
        // Bước OTP còn REQUIRED nhưng required action đã tắt (đúng trạng thái hiện tại của realm nội bộ).
        keycloak.action("xnk-internal").put("enabled", false);
        keycloak.action("xnk-internal").put("defaultAction", false);

        OtpSecurityStatus status = service.status();

        assertThat(status.consistent()).isFalse();
        assertThat(status.enabled()).isFalse();
    }

    @Test
    void realmsWhoseOtpStepIsDisabledAndActionOffAreConsistentlyOff() {
        keycloak.setOtp(false);

        OtpSecurityStatus status = service.status();

        assertThat(status.consistent()).isTrue();
        assertThat(status.enabled()).isFalse();
    }

    @Test
    void readsOtpStepFromPartnersOwnBrowserFlowNotFromInternalOne() {
        keycloak.setOtp(true);
        keycloak.browserFlow.put("xnk-partner", "partner-browser");
        keycloak.flows.put(key("xnk-partner", "partner-browser"), new ArrayList<>(List.of(
                execution("p-sub", "authenticationFlow", true, "displayName", "partner-forms"))));
        keycloak.flows.put(key("xnk-partner", "partner-forms"), new ArrayList<>(List.of(
                execution("p-otp", "providerId", "auth-otp-form", "requirement", "DISABLED"))));

        OtpSecurityStatus status = service.status();

        assertThat(status.realms().get(1).otpRequirement()).isEqualTo("DISABLED");
        assertThat(status.consistent()).isFalse();
    }

    private static EventEnvelope.Actor actor() {
        return EventEnvelope.Actor.user(ACTOR_ID, null, null);
    }

    private static String key(String realm, String flow) {
        return realm + "|" + flow;
    }

    private static Map<String, Object> execution(String id, Object... kv) {
        Map<String, Object> e = new HashMap<>();
        e.put("id", id);
        for (int i = 0; i < kv.length; i += 2) {
            e.put(String.valueOf(kv[i]), kv[i + 1]);
        }
        return e;
    }

    private static MasterProperties properties() {
        return new MasterProperties(List.of(), "unused",
                new MasterProperties.Keycloak("http://kc.test", "client", "secret"));
    }

    /**
     * Keycloak giả: mỗi realm có luồng trình duyệt riêng, bước OTP nằm trong luồng con (như cấu hình thật). Có thể
     * cho một realm lỗi khi cập nhật, hoặc lỗi từ lần cập nhật thứ n của realm đó.
     */
    private static final class FakeKeycloak extends KeycloakAdminClient {

        final Map<String, String> browserFlow = new HashMap<>();
        final Map<String, List<Map<String, Object>>> flows = new HashMap<>();
        final Map<String, Map<String, Object>> actions = new HashMap<>();
        final Set<String> failUpdatesFor = new HashSet<>();
        final Map<String, Integer> failFromUpdate = new HashMap<>();
        final Map<String, Integer> updateCount = new HashMap<>();
        boolean unreachable;

        FakeKeycloak() {
            super(RestClient.builder(), properties());
        }

        void setOtp(boolean on) {
            for (String realm : REALMS) {
                String top = "browser-" + realm;
                String forms = "forms-" + realm;
                browserFlow.put(realm, top);
                flows.put(key(realm, top), new ArrayList<>(List.of(
                        execution("cookie-" + realm, "providerId", "auth-cookie", "requirement", "ALTERNATIVE"),
                        execution("sub-" + realm, "authenticationFlow", true, "displayName", forms,
                                "requirement", "REQUIRED"))));
                flows.put(key(realm, forms), new ArrayList<>(List.of(
                        execution("pwd-" + realm, "providerId", "auth-username-password-form",
                                "requirement", "REQUIRED"),
                        execution("otp-" + realm, "providerId", "auth-otp-form",
                                "requirement", on ? "REQUIRED" : "DISABLED"))));
                actions.put(realm, new HashMap<>(Map.of("alias", "CONFIGURE_TOTP", "providerId", "CONFIGURE_TOTP",
                        "enabled", on, "defaultAction", on)));
            }
        }

        String requirement(String realm) {
            return String.valueOf(otp(realm).get("requirement"));
        }

        Map<String, Object> action(String realm) {
            return actions.get(realm);
        }

        private Map<String, Object> otp(String realm) {
            return flows.get(key(realm, "forms-" + realm)).stream()
                    .filter(e -> "auth-otp-form".equals(e.get("providerId"))).findFirst().orElseThrow();
        }

        @Override
        public String getBrowserFlowAlias(String realm) {
            failIfUnreachable();
            return browserFlow.get(realm);
        }

        @Override
        public List<Map<String, Object>> getFlowExecutions(String realm, String flowAlias) {
            failIfUnreachable();
            List<Map<String, Object>> out = new ArrayList<>();
            for (Map<String, Object> e : flows.getOrDefault(key(realm, flowAlias), List.of())) {
                out.add(new HashMap<>(e));
            }
            return out;
        }

        @Override
        public void updateFlowExecution(String realm, String flowAlias, Map<String, Object> execution) {
            failIfUpdateFails(realm);
            List<Map<String, Object>> list = flows.get(key(realm, flowAlias));
            for (int i = 0; i < list.size(); i++) {
                if (list.get(i).get("id").equals(execution.get("id"))) {
                    list.set(i, new HashMap<>(execution));
                    return;
                }
            }
            throw new RestClientException("execution không tồn tại trong luồng " + flowAlias);
        }

        @Override
        public Map<String, Object> getRequiredAction(String realm, String alias) {
            failIfUnreachable();
            return new HashMap<>(actions.get(realm));
        }

        @Override
        public void updateRequiredAction(String realm, String alias, Map<String, Object> representation) {
            failIfUpdateFails(realm);
            actions.put(realm, new HashMap<>(representation));
        }

        private void failIfUnreachable() {
            if (unreachable) {
                throw new RestClientException("connection refused");
            }
        }

        private void failIfUpdateFails(String realm) {
            int n = updateCount.merge(realm, 1, Integer::sum);
            boolean fromN = failFromUpdate.containsKey(realm) && n >= failFromUpdate.get(realm);
            if (failUpdatesFor.contains(realm) || fromN) {
                throw new RestClientException("Keycloak 503 cho " + realm);
            }
        }
    }
}
