package vn.xnk.trade.lc;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.trade.contract.Contract;
import vn.xnk.trade.contract.ContractRepository;
import vn.xnk.trade.contract.ContractStatus;
import vn.xnk.trade.lc.LcDeadlines.Deadline;
import vn.xnk.trade.lc.LcDtos.LcHistoryEntry;
import vn.xnk.trade.lc.LcDtos.LetterOfCreditView;
import vn.xnk.trade.lc.LcDtos.LetterOfCreditWrite;
import vn.xnk.trade.order.TradeOrderRepository;

/**
 * Thư tín dụng (thiết kế F6): tạo cho hợp đồng đã duyệt, sửa ở DRAFT và ISSUED, chuyển trạng thái có lịch sử chỉ thêm.
 * Ngoài phạm vi theo id là 404 (FR-004).
 */
@Service
public class LcService {

    static final int DEFAULT_PRESENTATION_DAYS = 21;
    private static final String UNIQUE_NO = "uq_letter_of_credit_no";

    /** Bộ lọc danh sách (contracts/openapi: status, contractId, partnerId, branchId). */
    public record LcFilter(LcStatus status, UUID contractId, UUID partnerId, UUID branchId) {
    }

    private final LetterOfCreditRepository letters;
    private final LcStatusHistoryRepository history;
    private final ContractRepository contracts;
    private final TradeOrderRepository orders;
    private final Clock clock;

    public LcService(LetterOfCreditRepository letters, LcStatusHistoryRepository history,
            ContractRepository contracts, TradeOrderRepository orders, Clock clock) {
        this.letters = letters;
        this.history = history;
        this.contracts = contracts;
        this.orders = orders;
        this.clock = clock;
    }

    /**
     * Hạn còn theo dõi gần nhất trước, rồi L/C không có hạn, cuối cùng là L/C đã đóng; id phân định khi trùng ngày.
     * Con trỏ mang đủ ba giá trị nên thứ tự ổn định giữa các trang.
     */
    @Transactional(readOnly = true)
    public CursorPage<LetterOfCreditView> list(AccessContext ctx, LcFilter f, String cursor, int limit) {
        Specification<LetterOfCredit> spec = ScopeSpecifications.<LetterOfCredit>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(f.branchId()))
                .and(afterCursor(cursor));
        if (f.status() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("status"), f.status()));
        }
        if (f.contractId() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("contractId"), f.contractId()));
        }
        if (f.partnerId() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("partnerId"), f.partnerId()));
        }
        List<LetterOfCredit> rows = letters.findAll(spec,
                PageRequest.of(0, limit + 1, Sort.by("listRank", "listDate", "id"))).getContent();
        CursorPage<LetterOfCredit> page = CursorPage.of(rows, limit,
                l -> CursorCodec.encode(l.getListRank() + ":" + l.getListDate(), l.getId()));
        return new CursorPage<>(page.items().stream().map(l -> view(l, null)).toList(), page.nextCursor());
    }

    @Transactional(readOnly = true)
    public LetterOfCreditView get(AccessContext ctx, UUID id) {
        LetterOfCredit lc = letters.findScopedById(id, ctx).orElseThrow(LcService::notFound);
        List<LcHistoryEntry> steps = history.findByLcIdOrderByAtAscIdAsc(id).stream()
                .map(h -> new LcHistoryEntry(h.getFromStatus(), h.getToStatus(), h.getActorId(), h.getNote(),
                        h.getAt()))
                .toList();
        return view(lc, steps);
    }

    @Transactional
    @Audited(action = "lc.create", entityType = "LetterOfCredit")
    public LetterOfCreditView create(AccessContext ctx, UUID id, LetterOfCreditWrite cmd) {
        Contract contract = contracts.findScopedById(cmd.contractId(), ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy hợp đồng"));
        if (contract.getStatus() != ContractStatus.APPROVED) {
            throw invalid("contractId", "Hợp đồng chưa được duyệt");
        }
        LetterOfCredit lc = new LetterOfCredit(id, contract, terms(ctx, contract.getId(), cmd));
        save(lc);
        record(lc.getId(), null, LcStatus.DRAFT, ctx, null);
        return view(lc, null);
    }

    @Transactional
    @Audited(action = "lc.update", entityType = "LetterOfCredit")
    public LetterOfCreditView update(AccessContext ctx, UUID id, long expectedVersion, LetterOfCreditWrite cmd) {
        LetterOfCredit lc = lockScoped(ctx, id, expectedVersion);
        LcStateMachine.requireEditable(lc.getStatus());
        if (!lc.getContractId().equals(cmd.contractId())) {
            throw invalid("contractId", "Không đổi hợp đồng của L/C đã lập");
        }
        lc.apply(terms(ctx, lc.getContractId(), cmd));
        save(lc);
        return view(lc, null);
    }

    @Transactional
    @Audited(action = "lc.change_status", entityType = "LetterOfCredit")
    public LetterOfCreditView changeStatus(AccessContext ctx, UUID id, long expectedVersion, LcStatus to,
            String rawNote) {
        LetterOfCredit lc = lockScoped(ctx, id, expectedVersion);
        LcStatus from = lc.getStatus();
        String note = blankToNull(rawNote);
        lc.changeStatus(LcStateMachine.move(from, to, note));
        letters.saveAndFlush(lc);
        record(id, from, to, ctx, note);
        return view(lc, null);
    }

    /** Kiểm phạm vi mà không nạp entity, rồi khóa dòng: phiên bản so sánh luôn là phiên bản mới nhất. */
    private LetterOfCredit lockScoped(AccessContext ctx, UUID id, long expectedVersion) {
        Specification<LetterOfCredit> scoped = ScopeSpecifications.<LetterOfCredit>of(ctx)
                .and((root, q, cb) -> cb.equal(root.get("id"), id));
        if (!letters.exists(scoped)) {
            throw notFound();
        }
        LetterOfCredit lc = letters.lockById(id).orElseThrow(LcService::notFound);
        if (lc.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
        return lc;
    }

    /** Trùng số L/C trong cùng hợp đồng do ràng buộc duy nhất chặn, nên hai yêu cầu đồng thời cũng không lọt. */
    private void save(LetterOfCredit lc) {
        try {
            letters.saveAndFlush(lc);
        } catch (DataIntegrityViolationException ex) {
            if (String.valueOf(ex.getMostSpecificCause().getMessage()).contains(UNIQUE_NO)) {
                throw invalid("lcNo", "Số L/C đã có trong hợp đồng này");
            }
            throw ex;
        }
    }

    private void record(UUID lcId, LcStatus from, LcStatus to, AccessContext ctx, String note) {
        history.save(new LcStatusHistory(Ids.newUuidV7(), lcId, from, to, ctx.userId(), note, Instant.now(clock)));
    }

    private LetterOfCredit.Terms terms(AccessContext ctx, UUID contractId, LetterOfCreditWrite cmd) {
        BigDecimal amount = new BigDecimal(cmd.amount()).setScale(4);
        if (amount.signum() <= 0) {
            throw invalid("amount", "Giá trị L/C phải lớn hơn 0");
        }
        if (cmd.latestShipmentDate().isBefore(cmd.issueDate())) {
            throw invalid("latestShipmentDate", "Ngày giao hàng chậm nhất phải không trước ngày phát hành");
        }
        if (cmd.expiryDate().isBefore(cmd.latestShipmentDate())) {
            throw invalid("expiryDate", "Ngày hết hạn phải không trước ngày giao hàng chậm nhất");
        }
        // Ngày tương lai sẽ làm ngừng nhắc hạn giao hàng và chặn ngày khởi hành thực tế từ lô hàng.
        if (cmd.shippedDate() != null && cmd.shippedDate().isAfter(BusinessDates.today(clock))) {
            throw invalid("shippedDate", "Ngày giao hàng không được sau hôm nay");
        }
        if (cmd.orderId() != null) {
            orders.findScopedById(cmd.orderId(), ctx)
                    .filter(o -> o.getContractId().equals(contractId))
                    .orElseThrow(() -> invalid("orderId", "Đơn hàng không thuộc hợp đồng của L/C"));
        }
        return new LetterOfCredit.Terms(cmd.lcNo().trim(), cmd.orderId(), cmd.issuingBank().trim(),
                blankToNull(cmd.advisingBank()), amount,
                cmd.tolerancePercent() == null ? null : new BigDecimal(cmd.tolerancePercent()).setScale(2),
                cmd.issueDate(), cmd.expiryDate(), cmd.latestShipmentDate(),
                cmd.presentationDays() == null ? DEFAULT_PRESENTATION_DAYS : cmd.presentationDays(),
                cmd.shippedDate(), blankToNull(cmd.note()));
    }

    private LetterOfCreditView view(LetterOfCredit l, List<LcHistoryEntry> steps) {
        Deadline next = LcDeadlines.next(l).orElse(null);
        return new LetterOfCreditView(l.getId(), l.getLcNo(), l.getContractId(), l.getContractNo(), l.getOrderId(),
                l.getPartnerId(), l.getBranchId(), l.getDirection(), l.getIssuingBank(), l.getAdvisingBank(),
                l.getCurrency(), l.getAmount().toPlainString(),
                l.getTolerancePercent() == null ? null : l.getTolerancePercent().toPlainString(), l.getIssueDate(),
                l.getExpiryDate(), l.getLatestShipmentDate(), l.getPresentationDays(), l.getShippedDate(),
                LcDeadlines.presentation(l.getExpiryDate(), l.getShippedDate(), l.getPresentationDays()),
                l.getStatus(), next == null ? null : next.type(), next == null ? null : next.date(),
                next == null ? null : ChronoUnit.DAYS.between(BusinessDates.today(clock), next.date()),
                l.getNote(), l.getVersion(), steps);
    }

    private static Specification<LetterOfCredit> afterCursor(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return (root, q, cb) -> cb.conjunction();
        }
        CursorCodec.Position position = CursorCodec.decode(cursor);
        int rank;
        LocalDate date;
        try {
            String[] parts = position.sortValue().split(":", 2);
            rank = Integer.parseInt(parts[0]);
            date = LocalDate.parse(parts.length < 2 ? "" : parts[1]);
        } catch (NumberFormatException | DateTimeException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
        return (root, q, cb) -> cb.or(
                cb.greaterThan(root.<Integer>get("listRank"), rank),
                cb.and(cb.equal(root.get("listRank"), rank), cb.or(
                        cb.greaterThan(root.<LocalDate>get("listDate"), date),
                        cb.and(cb.equal(root.get("listDate"), date),
                                cb.greaterThan(root.<UUID>get("id"), position.id())))));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static ApiException notFound() {
        return new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy L/C");
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
