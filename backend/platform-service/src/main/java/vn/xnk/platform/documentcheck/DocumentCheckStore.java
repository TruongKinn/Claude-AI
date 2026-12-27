package vn.xnk.platform.documentcheck;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.crypto.FieldCipher;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.documentcheck.CheckTypes.ExtractedLine;
import vn.xnk.platform.documentcheck.CheckTypes.Extraction;
import vn.xnk.platform.documentcheck.CheckTypes.Finding;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;
import vn.xnk.platform.documentcheck.CheckTypes.Outcome;
import vn.xnk.platform.documentcheck.CheckTypes.Result;

/**
 * Lưu và đọc kết quả đối chiếu; tách khỏi {@link DocumentCheckService} để transaction không ôm các lời gọi HTTP.
 * Dữ liệu trích và phát hiện chứa giá thương mại nên được mã hóa bằng khóa mức cột của xnk-common.
 */
@Service
public class DocumentCheckStore {

    /** Bối cảnh của một lần chạy: ai, chứng từ nào, nhà cung cấp nào. */
    record RunInfo(UUID userId, UUID documentId, int documentVersion, Kind kind, UUID orderId, UUID branchId,
            UUID partnerId, String provider, String model) {
    }

    /** Kết quả trả ra API (openapi DocumentCheck). */
    public record View(UUID id, UUID documentId, int documentVersion, UUID orderId, Result result, String provider,
            String model, String extractedNumber, String extractedCurrency, String extractedTotal,
            List<ExtractedLine> lines, List<Finding> findings, UUID createdBy, Instant createdAt) {
    }

    /** Phần được mã hóa. */
    record Payload(Extraction extraction, List<Finding> findings) {
    }

    private final DocumentCheckRepository checks;
    private final FieldCipher cipher;
    private final ObjectMapper json;
    private final AuditPublisher audit;
    private final Clock clock = Clock.systemUTC();

    DocumentCheckStore(DocumentCheckRepository checks, FieldCipher cipher, ObjectMapper json, AuditPublisher audit) {
        this.checks = checks;
        this.cipher = cipher;
        this.json = json;
        this.audit = audit;
    }

    @Transactional
    public View save(RunInfo run, Extraction extraction, Outcome outcome) {
        String payload = cipher.encryptText(json.writeValueAsString(new Payload(extraction, outcome.findings())));
        // PostgreSQL lưu tới micro giây: cắt trước để POST và GET trả cùng một giá trị.
        DocumentCheckRecord saved = checks.save(new DocumentCheckRecord(Ids.newUuidV7(), run.documentId(),
                run.documentVersion(), run.kind(), run.orderId(), outcome.result(), run.provider(), run.model(),
                payload, run.userId(), clock.instant().truncatedTo(ChronoUnit.MICROS)));
        audit(run, outcome.result().name(), outcome.findings().size());
        return toView(saved);
    }

    /** Đã gửi (hoặc cố gửi) chứng từ ra ngoài nhưng không có kết quả: vẫn phải có dấu vết kiểm toán. */
    @Transactional
    public void recordFailure(RunInfo run) {
        audit(run, "FAILED", 0);
    }

    @Transactional(readOnly = true)
    public List<View> history(UUID documentId) {
        return checks.findTop20ByDocumentIdOrderByCreatedAtDescIdDesc(documentId).stream().map(this::toView)
                .toList();
    }

    /**
     * Dòng hàng của lần đối chiếu mới nhất đọc được với loại chứng từ này của đơn; rỗng nếu chưa có. Lần không trích
     * được dòng nào bị bỏ qua, cả lần của phiên bản cũ khi cùng chứng từ đã được đối chiếu ở phiên bản mới hơn.
     */
    @Transactional(readOnly = true)
    public List<ExtractedLine> latestLines(UUID orderId, Kind kind) {
        Map<UUID, Integer> newestVersion = new HashMap<>();
        for (DocumentCheckRecord c : checks.findTop50ByOrderIdAndDocumentTypeOrderByCreatedAtDescIdDesc(orderId,
                kind)) {
            if (c.getDocumentVersion() < newestVersion.merge(c.getDocumentId(), c.getDocumentVersion(), Math::max)) {
                continue;
            }
            List<ExtractedLine> lines = payloadOf(c).extraction().lines();
            if (!lines.isEmpty()) {
                return lines;
            }
        }
        return List.of();
    }

    private View toView(DocumentCheckRecord c) {
        Payload payload = payloadOf(c);
        Extraction e = payload.extraction();
        return new View(c.getId(), c.getDocumentId(), c.getDocumentVersion(), c.getOrderId(), c.getResult(),
                c.getProvider(), c.getModel(), e.number(), e.currency(), e.total(), e.lines(), payload.findings(),
                c.getCreatedBy(), c.getCreatedAt());
    }

    private Payload payloadOf(DocumentCheckRecord c) {
        return json.readValue(cipher.decryptText(c.getPayloadEnc()), Payload.class);
    }

    /** Không ghi nội dung chứng từ, số tiền hay phát hiện cụ thể vào nhật ký. */
    private void audit(RunInfo run, String result, int findings) {
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("documentVersion", run.documentVersion());
        after.put("provider", run.provider());
        after.put("model", run.model());
        after.put("result", result);
        after.put("findingCount", findings);
        audit.publish(AuditPublisher.Kind.ACCESS, "document.check", "Document", run.documentId(), run.branchId(),
                run.partnerId(), EventEnvelope.Actor.user(run.userId(), run.branchId(), null), null, after);
    }
}
