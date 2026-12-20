package vn.xnk.trade.aiapproval;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Band;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Check;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Facts;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Line;
import vn.xnk.trade.contract.ContractStatus;
import vn.xnk.trade.order.OrderOrigin;
import vn.xnk.trade.order.OrderStatus;

/** Từng điều kiện của thiết kế mục 4: đúng thì qua, sai hoặc không xác minh được thì chặn. */
class AutoApprovalEvaluatorTest {

    private static final UUID AI = UUID.fromString(AiApprovalSettings.DEFAULT_APPROVER_ID);
    private static final UUID CLERK = UUID.randomUUID();

    /** Bộ dữ kiện đạt mọi điều kiện; mỗi test đổi đúng một thứ. */
    private static Builder good() {
        return new Builder();
    }

    private static final class Builder {
        OrderStatus status = OrderStatus.SUBMITTED;
        OrderOrigin origin = OrderOrigin.MANUAL;
        UUID submittedBy = CLERK;
        ContractStatus contractStatus = ContractStatus.APPROVED;
        boolean effective = true;
        boolean currencyMatches = true;
        BigDecimal orderTotal = new BigDecimal("200");
        BigDecimal contractValue = new BigDecimal("1000");
        BigDecimal committed = new BigDecimal("300");
        Boolean requiresDirector = false;
        boolean partnerActive = true;
        boolean partnerHistory = true;
        int lineCount = 1;
        BigDecimal maxOrder = new BigDecimal("500");
        int approvedToday = 0;
        int cap = 20;
        List<Line> lines = List.of(new Line(UUID.randomUUID(), new BigDecimal("10"), true,
                new Band(new BigDecimal("5"), new BigDecimal("20"))));

        Facts build() {
            return new Facts(status, origin, submittedBy, AI, contractStatus, effective, currencyMatches, orderTotal,
                    contractValue, committed, requiresDirector, partnerActive, partnerHistory, lineCount, 50,
                    maxOrder, approvedToday, cap, lines);
        }
    }

    private static List<String> failed(Builder b) {
        return AutoApprovalEvaluator.evaluate(b.build()).stream().filter(c -> !c.ok()).map(Check::code).toList();
    }

    @Test
    void allConditionsHoldMeansApprove() {
        List<Check> checks = AutoApprovalEvaluator.evaluate(good().build());
        assertThat(AutoApprovalEvaluator.allOk(checks)).isTrue();
        assertThat(checks).extracting(Check::code).containsExactly("A_STATUS", "B_CONTRACT", "C_CREDIT", "D_PRICE",
                "E_THRESHOLD", "F_CURRENCY", "G_ACTIVE", "H_LIMITS", "I_AUTHORSHIP", "J_DAILY_CAP",
                "L_PARTNER_HISTORY");
    }

    @Test
    void orderNotSubmittedIsBlocked() {
        Builder b = good();
        b.status = OrderStatus.DRAFT;
        assertThat(failed(b)).containsExactly("A_STATUS");
    }

    @Test
    void unapprovedOrExpiredContractIsBlocked() {
        Builder b = good();
        b.contractStatus = ContractStatus.PENDING_APPROVAL;
        assertThat(failed(b)).containsExactly("B_CONTRACT");
        b = good();
        b.effective = false;
        assertThat(failed(b)).containsExactly("B_CONTRACT");
        b = good();
        b.contractStatus = null;
        assertThat(failed(b)).containsExactly("B_CONTRACT");
    }

    @Test
    void creditIsExactlyAtLimitOkAndOverLimitBlocked() {
        Builder b = good();
        b.committed = new BigDecimal("800");
        assertThat(failed(b)).isEmpty();
        b.committed = new BigDecimal("800.0001");
        assertThat(failed(b)).containsExactly("C_CREDIT");
    }

    @Test
    void unknownCreditIsBlocked() {
        Builder b = good();
        b.committed = null;
        assertThat(failed(b)).containsExactly("C_CREDIT");
    }

    @Test
    void priceMustBeInsideBandAndBandMustExist() {
        Builder b = good();
        b.lines = List.of(new Line(UUID.randomUUID(), new BigDecimal("21"), true,
                new Band(new BigDecimal("5"), new BigDecimal("20"))));
        assertThat(failed(b)).containsExactly("D_PRICE");
        b.lines = List.of(new Line(UUID.randomUUID(), new BigDecimal("4.99"), true,
                new Band(new BigDecimal("5"), new BigDecimal("20"))));
        assertThat(failed(b)).containsExactly("D_PRICE");
        b.lines = List.of(new Line(UUID.randomUUID(), new BigDecimal("10"), true, null));
        assertThat(failed(b)).containsExactly("D_PRICE");
        b.lines = List.of(new Line(UUID.randomUUID(), new BigDecimal("5"), true,
                new Band(new BigDecimal("5"), new BigDecimal("20"))));
        assertThat(failed(b)).isEmpty();
    }

    @Test
    void ordersNeedingDirectorOrWithUnknownThresholdAreBlocked() {
        Builder b = good();
        b.requiresDirector = true;
        assertThat(failed(b)).containsExactly("E_THRESHOLD");
        b.requiresDirector = null;
        assertThat(failed(b)).containsExactly("E_THRESHOLD");
    }

    @Test
    void currencyMismatchIsBlocked() {
        Builder b = good();
        b.currencyMatches = false;
        assertThat(failed(b)).containsExactly("F_CURRENCY");
    }

    @Test
    void inactiveProductOrPartnerIsBlocked() {
        Builder b = good();
        b.lines = List.of(new Line(UUID.randomUUID(), new BigDecimal("10"), false,
                new Band(new BigDecimal("5"), new BigDecimal("20"))));
        assertThat(failed(b)).containsExactly("G_ACTIVE");
        b = good();
        b.partnerActive = false;
        assertThat(failed(b)).containsExactly("G_ACTIVE");
    }

    @Test
    void missingMaxOrderAmountMeansNeverAutoApprove() {
        Builder b = good();
        b.maxOrder = null;
        assertThat(failed(b)).containsExactly("H_LIMITS");
    }

    @Test
    void tooManyLinesOrTooLargeAnOrderIsBlocked() {
        Builder b = good();
        b.lineCount = 51;
        assertThat(failed(b)).containsExactly("H_LIMITS");
        b = good();
        b.orderTotal = new BigDecimal("500.01");
        b.committed = BigDecimal.ZERO;
        assertThat(failed(b)).containsExactly("H_LIMITS");
    }

    @Test
    void aiNeverApprovesItsOwnOrAiDraftedOrders() {
        Builder b = good();
        b.submittedBy = AI;
        assertThat(failed(b)).containsExactly("I_AUTHORSHIP");
        b = good();
        b.origin = OrderOrigin.AI_DRAFT;
        assertThat(failed(b)).containsExactly("I_AUTHORSHIP");
        b = good();
        b.submittedBy = null;
        assertThat(failed(b)).containsExactly("I_AUTHORSHIP");
    }

    @Test
    void dailyCapStopsApprovalOnceReached() {
        Builder b = good();
        b.cap = 3;
        b.approvedToday = 2;
        assertThat(failed(b)).isEmpty();
        b.approvedToday = 3;
        assertThat(failed(b)).containsExactly("J_DAILY_CAP");
        b.cap = 0;
        b.approvedToday = 0;
        assertThat(failed(b)).containsExactly("J_DAILY_CAP");
    }

    @Test
    void newPartnerWithoutHumanApprovedOrderIsBlocked() {
        Builder b = good();
        b.partnerHistory = false;
        assertThat(failed(b)).containsExactly("L_PARTNER_HISTORY");
    }

    @Test
    void detailsNeverContainAmounts() {
        Builder b = good();
        b.committed = new BigDecimal("999999");
        b.orderTotal = new BigDecimal("123456.78");
        b.maxOrder = new BigDecimal("1");
        String all = AutoApprovalEvaluator.evaluate(b.build()).stream().map(Check::detail)
                .reduce("", String::concat);
        assertThat(all).doesNotContain("999999").doesNotContain("123456");
    }
}
