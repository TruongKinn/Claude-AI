package vn.xnk.logistics.document;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import vn.xnk.logistics.shipment.ShipmentMode;
import vn.xnk.logistics.shipment.ShipmentStatus;

/**
 * Quy tắc kiểm tra bộ chứng từ của một lô hàng. Thuần logic, không truy cập cơ sở dữ liệu.
 *
 * <ul>
 *   <li>Bắt buộc: hóa đơn thương mại, phiếu đóng gói, và vận đơn (đường biển) hoặc vận đơn hàng không (đường hàng không).</li>
 *   <li>Tờ khai hải quan bắt buộc từ khi lô vào bước thông quan trở đi.</li>
 *   <li>C/O khuyến nghị (cảnh báo, không chặn).</li>
 *   <li>Số vận đơn trên chứng từ phải khớp số trên lô hàng.</li>
 * </ul>
 */
public final class ShipmentDocumentChecklist {

    /** Tình trạng tốt nhất của một loại chứng từ trong lô. */
    public enum ItemState { MISSING, REJECTED, DRAFT, SUBMITTED, APPROVED }

    public enum Severity { BLOCKER, WARNING }

    public record DocInput(DocumentType type, DocumentStatus status, String no) {
    }

    public record Item(DocumentType type, boolean required, ItemState state, String documentNo) {
    }

    public record Issue(Severity severity, String code, DocumentType type, String message) {
    }

    public record Result(boolean ready, List<Item> items, List<Issue> issues) {
    }

    private static final Set<ShipmentStatus> CUSTOMS_REQUIRED = EnumSet.of(
            ShipmentStatus.CUSTOMS_CLEARANCE, ShipmentStatus.DELIVERED, ShipmentStatus.CLOSED);

    private ShipmentDocumentChecklist() {
    }

    public static Result evaluate(ShipmentMode mode, ShipmentStatus status, String blNo, String awbNo,
            List<DocInput> docs) {
        List<DocumentType> required = new ArrayList<>(List.of(DocumentType.COMMERCIAL_INVOICE, DocumentType.PACKING_LIST,
                mode == ShipmentMode.AIR ? DocumentType.AIR_WAYBILL : DocumentType.BILL_OF_LADING));
        if (CUSTOMS_REQUIRED.contains(status)) {
            required.add(DocumentType.CUSTOMS_DECLARATION);
        }
        List<DocumentType> all = new ArrayList<>(required);
        all.add(DocumentType.CERTIFICATE_OF_ORIGIN);

        List<Item> items = new ArrayList<>();
        List<Issue> issues = new ArrayList<>();
        for (DocumentType type : all) {
            boolean isRequired = required.contains(type);
            DocInput best = best(type, docs);
            ItemState state = best == null ? ItemState.MISSING : stateOf(best.status());
            items.add(new Item(type, isRequired, state, best == null ? null : best.no()));
            if (state == ItemState.APPROVED) {
                continue;
            }
            if (!isRequired) {
                if (state == ItemState.MISSING) {
                    issues.add(new Issue(Severity.WARNING, "OPTIONAL_MISSING", type, "Chưa có giấy chứng nhận xuất xứ (C/O)."));
                }
                continue;
            }
            String code = state == ItemState.MISSING ? "REQUIRED_MISSING" : "REQUIRED_NOT_APPROVED";
            String msg = state == ItemState.MISSING ? "Thiếu chứng từ bắt buộc." : "Chứng từ chưa được duyệt (" + state + ").";
            issues.add(new Issue(Severity.BLOCKER, code, type, msg));
        }
        checkNumber(DocumentType.BILL_OF_LADING, blNo, "BL_NO_MISMATCH", "vận đơn", docs, issues);
        checkNumber(DocumentType.AIR_WAYBILL, awbNo, "AWB_NO_MISMATCH", "vận đơn hàng không", docs, issues);
        boolean ready = issues.stream().noneMatch(i -> i.severity() == Severity.BLOCKER);
        return new Result(ready, List.copyOf(items), List.copyOf(issues));
    }

    private static void checkNumber(DocumentType type, String shipmentNo, String code, String label, List<DocInput> docs,
            List<Issue> issues) {
        if (shipmentNo == null || shipmentNo.isBlank()) {
            return;
        }
        DocInput doc = best(type, docs);
        if (doc != null && doc.no() != null && !doc.no().isBlank()
                && !doc.no().trim().equalsIgnoreCase(shipmentNo.trim())) {
            issues.add(new Issue(Severity.BLOCKER, code, type,
                    "Số " + label + " trên chứng từ (" + doc.no() + ") khác số trên lô hàng (" + shipmentNo + ")."));
        }
    }

    /** Chứng từ tốt nhất của loại đó; bỏ qua {@code SUPERSEDED}. */
    private static DocInput best(DocumentType type, List<DocInput> docs) {
        DocInput best = null;
        for (DocInput d : docs) {
            if (d.type() != type || d.status() == DocumentStatus.SUPERSEDED) {
                continue;
            }
            if (best == null || stateOf(d.status()).ordinal() > stateOf(best.status()).ordinal()) {
                best = d;
            }
        }
        return best;
    }

    private static ItemState stateOf(DocumentStatus s) {
        return switch (s) {
            case APPROVED -> ItemState.APPROVED;
            case SUBMITTED -> ItemState.SUBMITTED;
            case DRAFT -> ItemState.DRAFT;
            case REJECTED, SUPERSEDED -> ItemState.REJECTED;
        };
    }
}
