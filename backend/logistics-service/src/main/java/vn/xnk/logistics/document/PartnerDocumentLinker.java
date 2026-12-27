package vn.xnk.logistics.document;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.shipment.Shipment;
import vn.xnk.logistics.shipment.ShipmentRepository;
import vn.xnk.logistics.shipment.ShipmentStatus;

/**
 * Gắn chứng từ của đối tác vào lô hàng để được tính trong bộ chứng từ của lô, vì đối tác không chọn lô. Chỉ gắn khi
 * đơn có đúng một lô chưa hủy; không có hoặc có nhiều lô thì giữ nguyên, không đoán. Chứng từ đang gắn vào lô đã hủy
 * được coi như chưa gắn. Không đụng chứng từ nội bộ. Lô mang chi nhánh và đối tác của đơn nên cùng phạm vi với chứng
 * từ. Mỗi lần gắn ghi kiểm toán trong transaction của thao tác gọi.
 */
@Component
public class PartnerDocumentLinker {

    private final DocumentRepository documents;
    private final ShipmentRepository shipments;
    private final AuditPublisher audit;

    public PartnerDocumentLinker(DocumentRepository documents, ShipmentRepository shipments, AuditPublisher audit) {
        this.documents = documents;
        this.shipments = shipments;
        this.audit = audit;
    }

    /** Khi nộp hoặc duyệt một chứng từ. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void link(AccessContext ctx, Document doc) {
        if (!needsLink(doc)) {
            return;
        }
        UUID only = onlyActiveShipment(doc.getOrderId());
        if (only != null) {
            apply(ctx, doc, only);
        }
    }

    /** Khi tạo hoặc hủy lô hàng (đã ghi xuống DB): gắn các chứng từ đối tác đã có của đơn. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void linkOrderDocuments(AccessContext ctx, UUID orderId) {
        UUID only = onlyActiveShipment(orderId);
        if (only == null) {
            return;
        }
        for (Document doc : documents.findByOrderIdAndSource(orderId, DocumentSource.PARTNER)) {
            if (needsLink(doc)) {
                apply(ctx, doc, only);
            }
        }
        try {
            documents.flush();
        } catch (ObjectOptimisticLockingFailureException ex) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Chứng từ của đơn vừa được thay đổi bởi người khác, vui lòng thử lại");
        }
    }

    private boolean needsLink(Document doc) {
        if (doc.getSource() != DocumentSource.PARTNER) {
            return false;
        }
        return doc.getShipmentId() == null || shipments.findById(doc.getShipmentId())
                .filter(s -> s.getStatus() == ShipmentStatus.CANCELLED).isPresent();
    }

    private UUID onlyActiveShipment(UUID orderId) {
        List<Shipment> active = shipments.findTop2ByOrderIdAndStatusNot(orderId, ShipmentStatus.CANCELLED);
        return active.size() == 1 ? active.get(0).getId() : null;
    }

    private void apply(AccessContext ctx, Document doc, UUID shipmentId) {
        Map<String, Object> before = doc.getShipmentId() == null ? null
                : Map.of("shipmentId", doc.getShipmentId().toString());
        doc.linkShipment(shipmentId);
        audit.publish(AuditPublisher.Kind.CHANGE, "document.link_shipment", "Document", doc.getId(),
                doc.getBranchId(), doc.getPartnerId(), EventEnvelope.Actor.user(ctx.userId(), null, null), before,
                Map.of("shipmentId", shipmentId.toString()));
    }
}
