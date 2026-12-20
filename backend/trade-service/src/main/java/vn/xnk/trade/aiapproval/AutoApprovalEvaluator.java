package vn.xnk.trade.aiapproval;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import vn.xnk.trade.contract.ContractStatus;
import vn.xnk.trade.order.OrderOrigin;
import vn.xnk.trade.order.OrderStatus;

/**
 * Đánh giá điều kiện "đủ thông tin" để AI được duyệt (thiết kế mục 4). Hàm thuần: nhận dữ kiện đã thu thập, trả
 * danh sách điều kiện. Mọi điều kiện phải đúng mới duyệt; điều kiện không xác minh được coi là sai (đóng khi không
 * chắc). Chi tiết của từng điều kiện không chứa số tiền.
 */
public final class AutoApprovalEvaluator {

    public record Check(String code, boolean ok, String detail) {
    }

    public record Band(BigDecimal min, BigDecimal max) {
    }

    /** Một dòng hàng; {@code band} null nghĩa là sản phẩm chưa có khung giá. */
    public record Line(UUID productId, BigDecimal unitPrice, boolean productActive, Band band) {
    }

    /**
     * @param committedValue tổng giá trị các đơn khác đã duyệt của cùng hợp đồng, null nếu không tính được
     * @param requiresDirector đơn thuộc diện cần Giám đốc duyệt theo ngưỡng; null nếu không lấy được ngưỡng
     * @param maxOrderAmount trần tiền một đơn của chi nhánh; null nghĩa là chưa đặt
     */
    public record Facts(
            OrderStatus status,
            OrderOrigin origin,
            UUID submittedBy,
            UUID aiApproverId,
            ContractStatus contractStatus,
            boolean contractEffective,
            boolean currencyMatchesContract,
            BigDecimal orderTotal,
            BigDecimal contractValue,
            BigDecimal committedValue,
            Boolean requiresDirector,
            boolean partnerActive,
            boolean partnerHasHumanApprovedOrder,
            int lineCount,
            int maxLines,
            BigDecimal maxOrderAmount,
            int approvedToday,
            int dailyCap,
            List<Line> lines) {
    }

    private AutoApprovalEvaluator() {
    }

    public static List<Check> evaluate(Facts f) {
        List<Check> checks = new ArrayList<>();
        checks.add(check("A_STATUS", f.status() == OrderStatus.SUBMITTED, "Đơn đang chờ duyệt",
                "Đơn không ở trạng thái chờ duyệt"));
        checks.add(check("B_CONTRACT", f.contractStatus() == ContractStatus.APPROVED && f.contractEffective(),
                "Hợp đồng đã duyệt và còn hiệu lực", "Hợp đồng chưa duyệt hoặc hết hiệu lực"));
        checks.add(credit(f));
        checks.add(price(f));
        checks.add(threshold(f));
        checks.add(check("F_CURRENCY", f.currencyMatchesContract(), "Đồng tiền khớp hợp đồng",
                "Đồng tiền không khớp hợp đồng"));
        checks.add(active(f));
        checks.add(limits(f));
        checks.add(authorship(f));
        checks.add(check("J_DAILY_CAP", f.approvedToday() < f.dailyCap(), "Còn trong trần số đơn trong ngày",
                "Đã đạt trần số đơn AI được duyệt trong ngày"));
        checks.add(check("L_PARTNER_HISTORY", f.partnerHasHumanApprovedOrder(),
                "Đối tác đã có đơn do người duyệt", "Đối tác chưa có đơn nào do người duyệt, cần duyệt tay"));
        return List.copyOf(checks);
    }

    public static boolean allOk(List<Check> checks) {
        return checks.stream().allMatch(Check::ok);
    }

    private static Check credit(Facts f) {
        if (f.committedValue() == null || f.contractValue() == null || f.orderTotal() == null) {
            return new Check("C_CREDIT", false, "Không tính được hạn mức còn lại của hợp đồng");
        }
        boolean within = f.committedValue().add(f.orderTotal()).compareTo(f.contractValue()) <= 0;
        return check("C_CREDIT", within, "Còn trong hạn mức hợp đồng", "Vượt hạn mức hợp đồng");
    }

    private static Check price(Facts f) {
        if (f.lines().isEmpty()) {
            return new Check("D_PRICE", false, "Đơn không có dòng hàng");
        }
        for (int i = 0; i < f.lines().size(); i++) {
            Line line = f.lines().get(i);
            if (line.band() == null) {
                return new Check("D_PRICE", false, "Dòng " + (i + 1) + ": sản phẩm chưa có khung giá");
            }
            if (line.unitPrice().compareTo(line.band().min()) < 0 || line.unitPrice().compareTo(line.band().max()) > 0) {
                return new Check("D_PRICE", false, "Dòng " + (i + 1) + ": đơn giá ngoài khung giá");
            }
        }
        return new Check("D_PRICE", true, "Đơn giá trong khung");
    }

    private static Check threshold(Facts f) {
        if (f.requiresDirector() == null) {
            return new Check("E_THRESHOLD", false, "Không lấy được ngưỡng duyệt");
        }
        return check("E_THRESHOLD", !f.requiresDirector(), "Dưới ngưỡng cần Giám đốc",
                "Đơn thuộc diện cần Giám đốc duyệt");
    }

    private static Check active(Facts f) {
        boolean productsActive = !f.lines().isEmpty() && f.lines().stream().allMatch(Line::productActive);
        return check("G_ACTIVE", productsActive && f.partnerActive(), "Sản phẩm và đối tác đang hoạt động",
                "Có sản phẩm hoặc đối tác không còn hoạt động");
    }

    private static Check limits(Facts f) {
        if (f.lineCount() > f.maxLines()) {
            return new Check("H_LIMITS", false, "Số dòng hàng vượt giới hạn");
        }
        if (f.maxOrderAmount() == null) {
            return new Check("H_LIMITS", false, "Chi nhánh chưa đặt trần tiền cho một đơn");
        }
        if (f.orderTotal() == null || f.orderTotal().compareTo(f.maxOrderAmount()) > 0) {
            return new Check("H_LIMITS", false, "Tổng tiền vượt trần một đơn của chi nhánh");
        }
        return new Check("H_LIMITS", true, "Trong giới hạn số dòng và trần tiền");
    }

    private static Check authorship(Facts f) {
        boolean byAi = f.submittedBy() != null && f.submittedBy().equals(f.aiApproverId());
        if (byAi) {
            return new Check("I_AUTHORSHIP", false, "Đơn do chính AI nộp");
        }
        if (f.origin() == OrderOrigin.AI_DRAFT) {
            return new Check("I_AUTHORSHIP", false, "Đơn do Trợ lý AI soạn, cần người duyệt");
        }
        if (f.submittedBy() == null) {
            return new Check("I_AUTHORSHIP", false, "Không xác định được người nộp");
        }
        return new Check("I_AUTHORSHIP", true, "Người nộp và AI là hai bên khác nhau");
    }

    private static Check check(String code, boolean ok, String okDetail, String failDetail) {
        return new Check(code, ok, ok ? okDetail : failDetail);
    }
}
