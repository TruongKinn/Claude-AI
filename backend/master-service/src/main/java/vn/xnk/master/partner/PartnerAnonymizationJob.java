package vn.xnk.master.partner;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.util.Ids;
import vn.xnk.master.common.MasterEventPublisher;

/**
 * Ẩn dữ liệu cá nhân của đối tác (FR-033, master-service.yaml anonymizePartnerPersonalData). Chỉ che các trường cá
 * nhân trên {@code partner} và {@code partner_contact}; không xóa dòng nào. Chứng từ kế toán đã ghi sổ nằm trong
 * finance-service và không được job này chạm tới, nên không có lệnh xóa nào ở đây.
 *
 * <p>Chạy đồng bộ trong yêu cầu và trả {@code DONE}. Đối tác đã ẩn thì lần gọi lại không đổi gì.
 */
@Component
public class PartnerAnonymizationJob {

    /** Trạng thái trong phản hồi (common.yaml JobRef). */
    public record JobRef(UUID id, String status) {
    }

    private final PartnerService partners;
    private final MasterEventPublisher events;

    public PartnerAnonymizationJob(PartnerService partners, MasterEventPublisher events) {
        this.partners = partners;
        this.events = events;
    }

    /** Đối tác ngoài phạm vi của người gọi là 404 (FR-025), qua {@link PartnerService#findScoped}. */
    @Transactional
    @Audited(action = "partner.anonymize", entityType = "Partner")
    public JobRef anonymize(AccessContext ctx, UUID partnerId) {
        Partner partner = partners.findScoped(ctx, partnerId);
        if (partner.getStatus() != PartnerStatus.ANONYMIZED) {
            partner.anonymize(Instant.now());
            events.publish("partner.changed", "Partner", partner.getId(), Map.of(
                    "partnerId", partner.getId().toString(),
                    "code", partner.getCode(),
                    "name", partner.getName(),
                    "status", partner.getStatus().name()));
        }
        return new JobRef(Ids.newUuidV7(), "DONE");
    }
}
