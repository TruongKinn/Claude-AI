package vn.xnk.logistics.document;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import vn.xnk.logistics.scan.ScanStatus;

/** Hình dạng JSON theo logistics-service.yaml (schemas Document, DocumentFile, StatusHistoryEntry, DownloadUrl). */
public final class DocumentDtos {

    private DocumentDtos() {
    }

    public record Write(
            @NotNull DocumentType type,
            @NotNull UUID orderId,
            UUID shipmentId,
            @Size(max = 1000) String note) {
    }

    /** Chứng từ do đối tác lập; CUSTOMS_DECLARATION bị từ chối ở service. */
    public record PartnerWrite(
            @NotNull DocumentType type,
            @NotNull UUID orderId,
            @Size(max = 1000) String note) {
    }

    public record Reject(@NotBlank @Size(max = 1000) String reason) {
    }

    public record View(
            UUID id,
            String no,
            DocumentType type,
            UUID orderId,
            UUID shipmentId,
            String note,
            UUID partnerId,
            UUID branchId,
            DocumentStatus status,
            UUID createdBy,
            UUID submittedBy,
            UUID approvedBy,
            String rejectReason,
            DocumentSource source,
            int currentVersion,
            List<FileView> files,
            long version) {
    }

    public record FileView(
            UUID id,
            int version,
            String fileName,
            String contentType,
            long sizeBytes,
            String sha256,
            ScanStatus scanStatus,
            UUID uploadedBy) {
    }

    public record HistoryView(
            DocumentStatus fromStatus,
            DocumentStatus toStatus,
            UUID actorId,
            String reason,
            Instant at) {
    }

    public record DownloadUrl(String url, Instant expiresAt) {
    }
}
