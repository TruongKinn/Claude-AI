package vn.xnk.logistics.document;

import static vn.xnk.logistics.document.DocumentStateMachine.Action;

import java.io.IOException;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.common.LogisticsEventPublisher;
import vn.xnk.logistics.document.DocumentDtos.DownloadUrl;
import vn.xnk.logistics.document.DocumentDtos.FileView;
import vn.xnk.logistics.document.DocumentDtos.HistoryView;
import vn.xnk.logistics.document.DocumentDtos.View;
import vn.xnk.logistics.document.FileValidator.AllowedType;
import vn.xnk.logistics.ref.RefOrder;
import vn.xnk.logistics.ref.RefOrderRepository;
import vn.xnk.logistics.scan.ScanStatus;
import vn.xnk.logistics.storage.ObjectStorageClient;

/**
 * Chứng từ: lập, sửa, tải tệp, nộp, duyệt, từ chối (FR-011 đến FR-015, FR-031).
 * Đối tác lập, tải tệp và nộp chứng từ của mình qua các phương thức {@code ...ByPartner}, dùng chung mọi quy tắc còn lại.
 * Mọi đọc đi qua phạm vi (404 khi ngoài phạm vi). Mọi lượt xem và tải ghi {@code audit.entry} loại ACCESS.
 */
@Service
public class DocumentService {

    /** Khu vực tạm trước khi quét (R19). */
    static final String PENDING_PREFIX = "pending/";

    private final DocumentRepository documents;
    private final DocumentFileRepository files;
    private final DocumentStatusHistoryRepository history;
    private final RefOrderRepository orders;
    private final PartnerDocumentLinker linker;
    private final ObjectStorageClient storage;
    private final FileValidator validator;
    private final SelfApprovalGuard selfApproval;
    private final LogisticsEventPublisher events;
    private final AuditPublisher audit;

    public DocumentService(DocumentRepository documents, DocumentFileRepository files,
            DocumentStatusHistoryRepository history, RefOrderRepository orders, PartnerDocumentLinker linker,
            ObjectStorageClient storage, FileValidator validator, SelfApprovalGuard selfApproval, LogisticsEventPublisher events,
            AuditPublisher audit) {
        this.documents = documents;
        this.files = files;
        this.history = history;
        this.orders = orders;
        this.linker = linker;
        this.storage = storage;
        this.validator = validator;
        this.selfApproval = selfApproval;
        this.events = events;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public CursorPage<View> list(AccessContext ctx, DocumentType type, DocumentStatus status, UUID orderId,
            UUID shipmentId, UUID branchId, String cursor, int limit) {
        Specification<Document> spec = ScopeSpecifications.<Document>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(branchId))
                .and((root, query, cb) -> cursor == null || cursor.isBlank()
                        ? cb.conjunction()
                        : cb.greaterThan(root.get("id"), CursorCodec.decode(cursor).id()));
        if (type != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("type"), type));
        }
        if (status != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (orderId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("orderId"), orderId));
        }
        if (shipmentId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("shipmentId"), shipmentId));
        }
        List<Document> fetched = documents.findAll(spec, PageRequest.of(0, limit + 1, Sort.by("id"))).getContent();
        CursorPage<Document> page = CursorPage.of(fetched, limit,
                d -> CursorCodec.encode(d.getId().toString(), d.getId()));
        return new CursorPage<>(page.items().stream().map(d -> toView(d, filesOf(d))).toList(), page.nextCursor());
    }

    /** Lượt xem chi tiết: ghi audit.entry loại ACCESS (FR-031). */
    @Transactional
    public View get(AccessContext ctx, UUID id) {
        Document doc = findScoped(ctx, id);
        audit.publish(AuditPublisher.Kind.ACCESS, "document.view", "Document", doc.getId(), doc.getBranchId(),
                doc.getPartnerId(), actor(ctx), null, null);
        return toView(doc, filesOf(doc));
    }

    @Transactional
    @Audited(action = "document.create", entityType = "Document")
    public View create(AccessContext ctx, UUID id, DocumentDtos.Write cmd) {
        return doCreate(ctx, id, cmd, DocumentSource.INTERNAL);
    }

    /** Đối tác lập chứng từ nháp cho đơn của mình; đơn của đối tác khác trả 404. Tờ khai hải quan do nội bộ lập. */
    @Transactional
    @Audited(action = "document.partner_create", entityType = "Document")
    public View createByPartner(AccessContext ctx, UUID id, DocumentDtos.PartnerWrite cmd) {
        requirePartnerRealm(ctx);
        if (cmd.type() == DocumentType.CUSTOMS_DECLARATION) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("type", "Đối tác không được nộp tờ khai hải quan");
        }
        return doCreate(ctx, id, new DocumentDtos.Write(cmd.type(), cmd.orderId(), null, cmd.note()),
                DocumentSource.PARTNER);
    }

    private View doCreate(AccessContext ctx, UUID id, DocumentDtos.Write cmd, DocumentSource source) {
        RefOrder order = findOrder(ctx, cmd.orderId());
        Document doc = new Document(id, newNo(), source, ctx.userId());
        doc.update(cmd.type(), cmd.orderId(), cmd.shipmentId(), cmd.note(), order.getPartnerId(), order.getBranchId());
        documents.saveAndFlush(doc);
        record(doc.getId(), null, DocumentStatus.DRAFT, ctx.userId(), null);
        return toView(doc, List.of());
    }

    @Transactional
    @Audited(action = "document.update", entityType = "Document")
    public View update(AccessContext ctx, UUID id, long expectedVersion, DocumentDtos.Write cmd) {
        Document doc = findScoped(ctx, id);
        requireInternalSource(doc);
        checkVersion(doc, expectedVersion);
        requireEditable(doc);
        RefOrder order = findOrder(ctx, cmd.orderId());
        doc.update(cmd.type(), cmd.orderId(), cmd.shipmentId(), cmd.note(), order.getPartnerId(), order.getBranchId());
        doc.touch(ctx.userId());
        documents.saveAndFlush(doc);
        return toView(doc, filesOf(doc));
    }

    /** Tải tệp: kiểm theo nội dung, đặt vào khu vực tạm, trạng thái PENDING cho tới khi quét xong (R19). */
    @Transactional
    @Audited(action = "document.upload_file", entityType = "Document")
    public FileView uploadFile(AccessContext ctx, UUID documentId, MultipartFile upload) {
        Document doc = findScoped(ctx, documentId);
        requireInternalSource(doc);
        return doUpload(ctx, doc, upload);
    }

    /** Đối tác tải tệp cho chứng từ do phía mình lập; cùng kiểm tra nội dung và quét mã độc. */
    @Transactional
    @Audited(action = "document.partner_upload_file", entityType = "Document")
    public FileView uploadFileByPartner(AccessContext ctx, UUID documentId, MultipartFile upload) {
        return doUpload(ctx, findPartnerOwned(ctx, documentId), upload);
    }

    private FileView doUpload(AccessContext ctx, Document doc, MultipartFile upload) {
        if (upload.getSize() > FileValidator.MAX_SIZE_BYTES) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE, "Tệp vượt quá 20 MB");
        }
        requireEditable(doc);
        byte[] content = readBytes(upload);
        AllowedType type = validator.validate(content);
        int version = doc.getStatus() == DocumentStatus.REJECTED ? doc.getCurrentVersion() + 1 : doc.getCurrentVersion();
        UUID fileId = Ids.newUuidV7();
        String pendingKey = PENDING_PREFIX + fileId;
        storage.put(pendingKey, content, type.contentType());
        DocumentFile file = new DocumentFile(fileId, doc.getId(), version, sanitize(upload.getOriginalFilename()),
                pendingKey, sha256(content), content.length, type.contentType(), ctx.userId(), Instant.now());
        files.saveAndFlush(file);
        return toFileView(file);
    }

    /** Cấp URL ký trước 60 giây. Chỉ với tệp đã quét sạch; mỗi lần cấp ghi audit.entry ACCESS (R18, FR-031). */
    @Transactional
    public DownloadUrl downloadUrl(AccessContext ctx, UUID documentId, UUID fileId) {
        Document doc = findScoped(ctx, documentId);
        DocumentFile file = files.findByIdAndDocumentId(fileId, doc.getId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy tệp"));
        if (file.getScanStatus() != ScanStatus.CLEAN) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Tệp chưa được quét sạch, chưa thể tải");
        }
        audit.publish(AuditPublisher.Kind.ACCESS, "document.file.download_url", "DocumentFile", file.getId(),
                doc.getBranchId(), doc.getPartnerId(), actor(ctx), null, null);
        URI url = storage.presignedGetUrl(file.getObjectKey());
        return new DownloadUrl(url.toString(), storage.presignedUrlExpiresAt());
    }

    @Transactional
    @Audited(action = "document.submit", entityType = "Document")
    public View submit(AccessContext ctx, UUID id, long expectedVersion) {
        Document doc = findScoped(ctx, id);
        requireInternalSource(doc);
        return doSubmit(ctx, doc, expectedVersion);
    }

    /** Đối tác nộp (hoặc nộp lại sau khi bị từ chối) chứng từ do phía mình lập. */
    @Transactional
    @Audited(action = "document.partner_submit", entityType = "Document")
    public View submitByPartner(AccessContext ctx, UUID id, long expectedVersion) {
        return doSubmit(ctx, findPartnerOwned(ctx, id), expectedVersion);
    }

    private View doSubmit(AccessContext ctx, Document doc, long expectedVersion) {
        checkVersion(doc, expectedVersion);
        DocumentStatus from = doc.getStatus();
        DocumentStateMachine.next(from, Action.SUBMIT, null);
        if (from == DocumentStatus.REJECTED) {
            doc.bumpVersion();
        }
        List<DocumentFile> current = files.findByDocumentIdAndVersion(doc.getId(), doc.getCurrentVersion());
        if (current.isEmpty() || current.stream().anyMatch(f -> f.getScanStatus() != ScanStatus.CLEAN)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Chứng từ cần ít nhất một tệp và mọi tệp của phiên bản hiện tại phải đã quét sạch");
        }
        linker.link(ctx, doc);
        doc.submit(ctx.userId());
        doc.touch(ctx.userId());
        documents.saveAndFlush(doc);
        record(doc.getId(), from, DocumentStatus.SUBMITTED, ctx.userId(), null);
        events.publish("document.submitted", "Document", doc.getId(), actor(ctx), Map.of(
                "documentId", doc.getId().toString(),
                "no", doc.getNo(),
                "type", doc.getType().name(),
                "orderId", doc.getOrderId().toString(),
                "partnerId", doc.getPartnerId().toString(),
                "branchId", doc.getBranchId().toString(),
                "submittedBy", ctx.userId().toString()));
        return toView(doc, filesOf(doc));
    }

    @Transactional
    @Audited(action = "document.approve", entityType = "Document")
    public View approve(AccessContext ctx, UUID id, long expectedVersion) {
        Document doc = findScoped(ctx, id);
        checkVersion(doc, expectedVersion);
        selfApproval.check(ctx.userId(), doc.getCreatedBy(), doc.getSubmittedBy());
        DocumentStateMachine.next(doc.getStatus(), Action.APPROVE, null);
        DocumentStatus from = doc.getStatus();
        linker.link(ctx, doc);
        doc.approve(ctx.userId());
        doc.touch(ctx.userId());
        documents.saveAndFlush(doc);
        record(doc.getId(), from, DocumentStatus.APPROVED, ctx.userId(), null);
        events.publish("document.approved", "Document", doc.getId(), actor(ctx), Map.of(
                "documentId", doc.getId().toString(),
                "type", doc.getType().name(),
                "orderId", doc.getOrderId().toString(),
                "partnerId", doc.getPartnerId().toString(),
                "approvedBy", ctx.userId().toString()));
        return toView(doc, filesOf(doc));
    }

    @Transactional
    @Audited(action = "document.reject", entityType = "Document")
    public View reject(AccessContext ctx, UUID id, long expectedVersion, String reason) {
        Document doc = findScoped(ctx, id);
        checkVersion(doc, expectedVersion);
        selfApproval.check(ctx.userId(), doc.getCreatedBy(), doc.getSubmittedBy());
        DocumentStatus from = doc.getStatus();
        DocumentStateMachine.next(from, Action.REJECT, reason);
        doc.reject(reason.trim());
        doc.touch(ctx.userId());
        documents.saveAndFlush(doc);
        record(doc.getId(), from, DocumentStatus.REJECTED, ctx.userId(), reason.trim());
        events.publish("document.rejected", "Document", doc.getId(), actor(ctx), Map.of(
                "documentId", doc.getId().toString(),
                "type", doc.getType().name(),
                "orderId", doc.getOrderId().toString(),
                "rejectedBy", ctx.userId().toString(),
                "reason", reason.trim()));
        return toView(doc, filesOf(doc));
    }

    @Transactional(readOnly = true)
    public List<HistoryView> history(AccessContext ctx, UUID id) {
        Document doc = findScoped(ctx, id);
        return this.history.findByDocumentIdOrderByAtAscIdAsc(doc.getId()).stream()
                .map(h -> new HistoryView(h.getFromStatus(), h.getToStatus(), h.getActorId(), h.getReason(),
                        h.getAt()))
                .toList();
    }

    private Document findScoped(AccessContext ctx, UUID id) {
        return documents.findScopedById(id, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy chứng từ"));
    }

    /** Chứng từ do chính đối tác này lập. Chứng từ nội bộ, kể cả của cùng đối tác, trả 404 như không tồn tại. */
    private Document findPartnerOwned(AccessContext ctx, UUID id) {
        requirePartnerRealm(ctx);
        return documents.findScopedById(id, ctx)
                .filter(d -> d.getSource() == DocumentSource.PARTNER)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy chứng từ"));
    }

    private static void requirePartnerRealm(AccessContext ctx) {
        if (ctx.realm() != Realm.PARTNER) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Chỉ tài khoản đối tác được dùng chức năng này");
        }
    }

    /** Nhân viên chỉ duyệt hoặc từ chối chứng từ của đối tác, không sửa, tải tệp hay nộp thay. */
    private static void requireInternalSource(Document doc) {
        if (doc.getSource() != DocumentSource.INTERNAL) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Chứng từ do đối tác lập, chỉ đối tác được sửa hoặc nộp");
        }
    }

    /** Đơn hàng phải nằm trong phạm vi và chưa bị hủy (R9 và FR-003). Ngoài phạm vi trả 404. */
    private RefOrder findOrder(AccessContext ctx, UUID orderId) {
        RefOrder order = orders.findById(orderId)
                .filter(o -> ScopeSpecifications.allows(ctx, o.getBranchId(), o.getPartnerId(), o.getCurrency()))
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đơn hàng"));
        if (!"APPROVED".equals(order.getStatus())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("orderId", "Đơn hàng không còn hiệu lực");
        }
        return order;
    }

    private static void checkVersion(Document doc, long expectedVersion) {
        if (doc.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
    }

    private static void requireEditable(Document doc) {
        if (!DocumentStateMachine.isEditable(doc.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Chỉ sửa hoặc tải tệp khi chứng từ ở DRAFT hoặc REJECTED");
        }
    }

    private void record(UUID documentId, DocumentStatus from, DocumentStatus to, UUID actorId, String reason) {
        history.save(new DocumentStatusHistory(Ids.newUuidV7(), documentId, from, to, actorId, reason, Instant.now()));
    }

    private List<DocumentFile> filesOf(Document doc) {
        return files.findByDocumentIdOrderByVersionAscUploadedAtAsc(doc.getId());
    }

    private View toView(Document doc, List<DocumentFile> fileList) {
        return new View(doc.getId(), doc.getNo(), doc.getType(), doc.getOrderId(), doc.getShipmentId(),
                doc.getNote(), doc.getPartnerId(), doc.getBranchId(), doc.getStatus(), doc.getCreatedBy(),
                doc.getSubmittedBy(), doc.getApprovedBy(), doc.getRejectReason(), doc.getSource(),
                doc.getCurrentVersion(),
                fileList.stream().map(DocumentService::toFileView).toList(), doc.getVersion());
    }

    private static FileView toFileView(DocumentFile f) {
        return new FileView(f.getId(), f.getVersion(), f.getFileName(), f.getContentType(), f.getSizeBytes(),
                f.getSha256(), f.getScanStatus(), f.getUploadedBy());
    }

    private static EventEnvelope.Actor actor(AccessContext ctx) {
        return EventEnvelope.Actor.user(ctx.userId(), null, null);
    }

    private static String newNo() {
        return "CT-" + Ids.newUuidV7().toString().substring(28).toUpperCase();
    }

    private static byte[] readBytes(MultipartFile upload) {
        try {
            return upload.getBytes();
        } catch (IOException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Không đọc được tệp tải lên");
        }
    }

    private static String sha256(byte[] content) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String sanitize(String name) {
        String base = name == null || name.isBlank() ? "tep" : name.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1);
        return base.length() > 255 ? base.substring(base.length() - 255) : base;
    }
}
