package vn.xnk.platform.documentcheck;

import java.math.BigDecimal;
import java.util.List;

/** Kiểu dữ liệu thuần của việc đối chiếu chứng từ (không phụ thuộc Spring, không phụ thuộc nhà cung cấp AI). */
public final class CheckTypes {

    private CheckTypes() {
    }

    /** Loại chứng từ được hỗ trợ; tên khớp DocumentType của logistics-service. */
    public enum Kind {
        COMMERCIAL_INVOICE("hóa đơn thương mại"),
        PACKING_LIST("phiếu đóng gói");

        private final String label;

        Kind(String label) {
            this.label = label;
        }

        public String label() {
            return label;
        }

        /** Loại còn lại của cặp, dùng để đối chiếu chéo số lượng. */
        public Kind other() {
            return this == COMMERCIAL_INVOICE ? PACKING_LIST : COMMERCIAL_INVOICE;
        }
    }

    public enum Result { MATCHED, MISMATCHED, INCONCLUSIVE }

    public enum Severity { MISMATCH, WARNING }

    public enum Code {
        CURRENCY, TOTAL, LINE_MISSING, LINE_EXTRA, QUANTITY, UNIT_PRICE, LINE_TOTAL, CROSS_DOCUMENT_QUANTITY, UNREADABLE
    }

    /** Một phát hiện (openapi DocumentCheckFinding). */
    public record Finding(Severity severity, Code code, String field, String expected, String actual,
            String message) {
    }

    /** Một dòng hàng do AI trích, giữ nguyên chữ in trên chứng từ (openapi ExtractedLine). */
    public record ExtractedLine(String description, String sku, String quantity, String unitPrice,
            String lineTotal) {
    }

    /** Dữ liệu AI trích từ chứng từ, đã kiểm tra khuôn dạng nhưng chưa diễn giải số. */
    public record Extraction(String number, String currency, String total, List<ExtractedLine> lines) {
    }

    /** Dòng hàng của đơn; {@code name} là tên sản phẩm nếu tra được, null nếu không. */
    public record OrderLine(String sku, String name, BigDecimal quantity, BigDecimal unitPrice,
            BigDecimal lineTotal) {
    }

    public record OrderData(String currency, BigDecimal total, List<OrderLine> lines) {
    }

    public record Outcome(Result result, List<Finding> findings) {
    }
}
