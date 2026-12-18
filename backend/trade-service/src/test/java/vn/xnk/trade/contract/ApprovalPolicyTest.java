package vn.xnk.trade.contract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Ngưỡng duyệt (FR-007) và giới hạn của người dùng (FR-003), với ngưỡng lấy từ master giả lập. */
class ApprovalPolicyTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 18);
    private static final BigDecimal THRESHOLD = new BigDecimal("100000.0000");

    private ApprovalThresholdClient thresholds;
    private ApprovalPolicy policy;

    @BeforeEach
    void setUp() {
        thresholds = mock(ApprovalThresholdClient.class);
        when(thresholds.effectiveThreshold(anyString(), any())).thenReturn(Optional.of(THRESHOLD));
        policy = new ApprovalPolicy(thresholds);
    }

    @Test
    void thresholdIsSnapshottedAndDirectorRequiredAtOrAboveIt() {
        ApprovalPolicy.Decision atThreshold = policy.evaluateSubmission("USD", THRESHOLD, TODAY);
        assertThat(atThreshold.thresholdSnapshot()).isEqualByComparingTo(THRESHOLD);
        assertThat(atThreshold.requiredRole()).isEqualTo("GIAM_DOC_XNK");
    }

    @Test
    void belowThresholdNoDirectorIsRequired() {
        ApprovalPolicy.Decision below = policy.evaluateSubmission("USD", new BigDecimal("99999.99"), TODAY);
        assertThat(below.thresholdSnapshot()).isEqualByComparingTo(THRESHOLD);
        assertThat(below.requiredRole()).isNull();
    }

    @Test
    void missingThresholdFailsSafeToDirectorApproval() {
        when(thresholds.effectiveThreshold(anyString(), any())).thenReturn(Optional.empty());
        ApprovalPolicy.Decision decision = policy.evaluateSubmission("EUR", new BigDecimal("10"), TODAY);
        assertThat(decision.thresholdSnapshot()).isNull();
        assertThat(decision.requiredRole()).isEqualTo("GIAM_DOC_XNK");
    }

    @Test
    void thresholdLookupUsesContractCurrencyAndBusinessDay() {
        policy.evaluateSubmission("USD", BigDecimal.ONE, TODAY);
        org.mockito.Mockito.verify(thresholds).effectiveThreshold("USD", TODAY);
    }

    @Test
    void masterFailureMapsToDependencyUnavailable() {
        when(thresholds.effectiveThreshold(anyString(), any())).thenThrow(new IllegalStateException("master down"));
        assertThatThrownBy(() -> policy.evaluateSubmission("USD", BigDecimal.ONE, TODAY))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
    }

    @Test
    void valueAboveUserLimitIsRejected() {
        AccessContext ctx = context(UUID.randomUUID(), Set.of("contract:create"), Map.of("USD", new BigDecimal("50000")));
        assertThatThrownBy(() -> policy.enforceUserLimit(ctx, "USD", new BigDecimal("50000.01")))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.SCOPE_VALUE_LIMIT_EXCEEDED));
    }

    @Test
    void valueAtUserLimitIsAllowed() {
        AccessContext ctx = context(UUID.randomUUID(), Set.of("contract:create"), Map.of("USD", new BigDecimal("50000")));
        policy.enforceUserLimit(ctx, "USD", new BigDecimal("50000"));
    }

    @Test
    void noLimitForCurrencyMeansUnlimited() {
        AccessContext ctx = context(UUID.randomUUID(), Set.of("contract:create"), Map.of("USD", new BigDecimal("50000")));
        policy.enforceUserLimit(ctx, "EUR", new BigDecimal("999999999"));
    }

    @Test
    void submitterCannotApproveOwnContract() {
        UUID user = UUID.randomUUID();
        AccessContext approver = context(user, Set.of("contract:approve"), Map.of());
        assertThatThrownBy(() -> policy.enforceApprover(approver, user, null))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.SELF_APPROVAL_FORBIDDEN));
    }

    @Test
    void approvalAboveThresholdNeedsDirectorRole() {
        AccessContext approver = context(UUID.randomUUID(), Set.of("contract:read"), Map.of());
        assertThatThrownBy(() -> policy.enforceApprover(approver, UUID.randomUUID(), "GIAM_DOC_XNK"))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.APPROVAL_ROLE_REQUIRED));
    }

    @Test
    void directorCanApproveAboveThreshold() {
        AccessContext director = context(UUID.randomUUID(), Set.of("contract:approve"), Map.of());
        policy.enforceApprover(director, UUID.randomUUID(), "GIAM_DOC_XNK");
    }

    @Test
    void anyApproverCanApproveBelowThreshold() {
        AccessContext approver = context(UUID.randomUUID(), Set.of("contract:approve"), Map.of());
        policy.enforceApprover(approver, UUID.randomUUID(), null);
    }

    private static AccessContext context(UUID userId, Set<String> permissions, Map<String, BigDecimal> limits) {
        return new AccessContext(userId, "sub-" + userId, Realm.INTERNAL, permissions,
                Set.of(UUID.randomUUID()), Set.of(), Set.of(), limits);
    }
}
