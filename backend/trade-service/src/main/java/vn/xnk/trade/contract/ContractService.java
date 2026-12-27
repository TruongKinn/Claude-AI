package vn.xnk.trade.contract;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.trade.common.Direction;
import vn.xnk.trade.common.TradeEventPublisher;
import vn.xnk.trade.contract.ContractDtos.ContractView;
import vn.xnk.trade.contract.ContractDtos.ContractWrite;
import vn.xnk.trade.ref.RefPartnerRepository;

/**
 * Hợp đồng: tạo, sửa, nộp, duyệt, từ chối, hủy, đóng. Mọi truy cập đi qua phạm vi (FR-004); ngoài phạm vi theo id là
 * 404, còn đồng tiền, đối tác ngoài phạm vi và giá trị vượt giới hạn người dùng bị 422 (FR-003). Thay đổi phát
 * sự kiện qua outbox và được ghi nhật ký kiểm toán (FR-006, FR-007).
 */
@Service
public class ContractService {

    private static final int MAX_PAGE_SIZE = 200;

    /** Bộ lọc danh sách (contracts/openapi: status, partnerId, direction, currency, signedDateFrom/To). */
    public record ContractFilter(ContractStatus status, UUID branchId, UUID partnerId, Direction direction,
            String currency, LocalDate signedDateFrom, LocalDate signedDateTo) {
    }

    private final ContractRepository contracts;
    private final ContractApprovalRepository approvals;
    private final RefPartnerRepository partners;
    private final ApprovalPolicy policy;
    private final TradeEventPublisher events;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public ContractService(ContractRepository contracts, ContractApprovalRepository approvals,
            RefPartnerRepository partners, ApprovalPolicy policy, TradeEventPublisher events, JdbcTemplate jdbc,
            Clock clock) {
        this.contracts = contracts;
        this.approvals = approvals;
        this.partners = partners;
        this.policy = policy;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public OffsetPage<ContractView> list(AccessContext ctx, ContractFilter f, int page, int size) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "size phải nằm trong khoảng 1 đến " + MAX_PAGE_SIZE);
        }
        Specification<Contract> spec = ScopeSpecifications.<Contract>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(f.branchId()));
        if (f.status() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("status"), f.status()));
        }
        if (f.partnerId() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("partnerId"), f.partnerId()));
        }
        if (f.direction() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("direction"), f.direction()));
        }
        if (f.currency() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("currency"), f.currency()));
        }
        if (f.signedDateFrom() != null) {
            spec = spec.and((root, q, cb) -> cb.greaterThanOrEqualTo(root.get("signedDate"), f.signedDateFrom()));
        }
        if (f.signedDateTo() != null) {
            spec = spec.and((root, q, cb) -> cb.lessThanOrEqualTo(root.get("signedDate"), f.signedDateTo()));
        }
        var result = contracts.findAll(spec, PageRequest.of(page, size, Sort.by("id")));
        return new OffsetPage<>(result.getContent().stream().map(this::view).toList(), page, size,
                result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public ContractView get(AccessContext ctx, UUID id) {
        return view(findScoped(ctx, id));
    }

    @Transactional
    @Audited(action = "contract.create", entityType = "Contract")
    public ContractView create(AccessContext ctx, UUID id, ContractWrite cmd) {
        BigDecimal value = parseValue(cmd.totalValue());
        validateDates(cmd.validFrom(), cmd.validTo());
        List<PaymentTerm> terms = PaymentTerms.parse(cmd.paymentTerms());
        checkScope(ctx, cmd.branchId(), cmd.partnerId(), cmd.currency());
        requireActivePartner(cmd.partnerId());
        policy.enforceUserLimit(ctx, cmd.currency(), value);
        Contract contract = new Contract(id, nextNo(), cmd.partnerId(), cmd.branchId(), cmd.direction(),
                cmd.incoterm(), blankToNull(cmd.incotermPlace()), cmd.currency(), value, cmd.signedDate(),
                cmd.validFrom(), cmd.validTo());
        contract.replacePaymentTerms(terms);
        contracts.saveAndFlush(contract);
        return view(contract);
    }

    /** Sửa hợp đồng nháp; sửa giá trị, đối tác, đồng tiền hoặc hướng của hợp đồng đã duyệt đưa về chờ duyệt. */
    @Transactional
    @Audited(action = "contract.update", entityType = "Contract")
    public ContractView update(AccessContext ctx, UUID id, long expectedVersion, ContractWrite cmd) {
        Contract contract = findScoped(ctx, id);
        checkVersion(contract, expectedVersion);
        BigDecimal value = parseValue(cmd.totalValue());
        validateDates(cmd.validFrom(), cmd.validTo());
        List<PaymentTerm> terms = PaymentTerms.parse(cmd.paymentTerms());
        boolean relevant = !contract.getPartnerId().equals(cmd.partnerId())
                || !contract.getCurrency().equals(cmd.currency())
                || contract.getDirection() != cmd.direction()
                || contract.getTotalValue().compareTo(value) != 0;
        ContractStatus next = ContractStateMachine.afterEdit(contract.getStatus(), relevant);
        checkScope(ctx, cmd.branchId(), cmd.partnerId(), cmd.currency());
        requireActivePartner(cmd.partnerId());
        policy.enforceUserLimit(ctx, cmd.currency(), value);
        contract.update(cmd.partnerId(), cmd.branchId(), cmd.direction(), cmd.incoterm(),
                blankToNull(cmd.incotermPlace()), cmd.currency(), value, cmd.signedDate(), cmd.validFrom(),
                cmd.validTo());
        contract.replacePaymentTerms(terms);
        contract.changeStatus(next);
        if (next == ContractStatus.PENDING_APPROVAL) {
            recordSubmission(contract, ctx);
        }
        contracts.saveAndFlush(contract);
        return view(contract);
    }

    @Transactional
    @Audited(action = "contract.submit", entityType = "Contract")
    public ContractView submit(AccessContext ctx, UUID id, long expectedVersion) {
        Contract contract = findScoped(ctx, id);
        checkVersion(contract, expectedVersion);
        contract.changeStatus(ContractStateMachine.submit(contract.getStatus()));
        recordSubmission(contract, ctx);
        contracts.saveAndFlush(contract);
        return view(contract);
    }

    @Transactional
    @Audited(action = "contract.approve", entityType = "Contract")
    public ContractView approve(AccessContext ctx, UUID id, long expectedVersion) {
        Contract contract = findScoped(ctx, id);
        checkVersion(contract, expectedVersion);
        contract.changeStatus(ContractStateMachine.approve(contract.getStatus()));
        ContractApproval pending = pendingApproval(contract);
        policy.enforceApprover(ctx, contract.getSubmittedBy(), pending.getRequiredRole());
        pending.decide(ApprovalDecision.APPROVED, ctx.userId(), Instant.now(clock));
        contract.markApprovedBy(ctx.userId());
        contracts.saveAndFlush(contract);
        events.publish("contract.approved", "Contract", contract.getId(), Map.of(
                "contractId", contract.getId().toString(),
                "no", contract.getNo(),
                "partnerId", contract.getPartnerId().toString(),
                "branchId", contract.getBranchId().toString(),
                "currency", contract.getCurrency(),
                "totalValue", contract.getTotalValue().toPlainString(),
                "direction", contract.getDirection().name()));
        return view(contract);
    }

    @Transactional
    @Audited(action = "contract.reject", entityType = "Contract")
    public ContractView reject(AccessContext ctx, UUID id, long expectedVersion, String reason) {
        Contract contract = findScoped(ctx, id);
        checkVersion(contract, expectedVersion);
        contract.changeStatus(ContractStateMachine.reject(contract.getStatus()));
        ContractApproval pending = pendingApproval(contract);
        policy.enforceApprover(ctx, contract.getSubmittedBy(), pending.getRequiredRole());
        pending.decide(ApprovalDecision.REJECTED, ctx.userId(), Instant.now(clock));
        contract.rejectWith(reason);
        contracts.saveAndFlush(contract);
        return view(contract);
    }

    @Transactional
    @Audited(action = "contract.cancel", entityType = "Contract")
    public ContractView cancel(AccessContext ctx, UUID id, long expectedVersion) {
        Contract contract = findScoped(ctx, id);
        checkVersion(contract, expectedVersion);
        contract.changeStatus(ContractStateMachine.cancel(contract.getStatus()));
        contracts.saveAndFlush(contract);
        return view(contract);
    }

    /**
     * Đóng hợp đồng đã duyệt. Chưa có endpoint trong contracts/openapi/trade-service.yaml nên không được gắn vào
     * controller; giữ ở tầng dịch vụ theo tasks T099.
     */
    @Transactional
    @Audited(action = "contract.close", entityType = "Contract")
    public ContractView close(AccessContext ctx, UUID id, long expectedVersion) {
        Contract contract = findScoped(ctx, id);
        checkVersion(contract, expectedVersion);
        contract.changeStatus(ContractStateMachine.close(contract.getStatus()));
        contracts.saveAndFlush(contract);
        return view(contract);
    }

    private Contract findScoped(AccessContext ctx, UUID id) {
        return contracts.findScopedById(id, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy hợp đồng"));
    }

    private void recordSubmission(Contract contract, AccessContext ctx) {
        ApprovalPolicy.Decision decision = policy.evaluateSubmission(contract.getCurrency(),
                contract.getTotalValue(), BusinessDates.today(clock));
        int submissionNo = (int) approvals.countByContractId(contract.getId()) + 1;
        approvals.save(new ContractApproval(Ids.newUuidV7(), contract.getId(), submissionNo,
                decision.requiredRole(), decision.thresholdSnapshot()));
        contract.markSubmittedBy(ctx.userId());
        events.publish("contract.submitted", "Contract", contract.getId(), Map.of(
                "contractId", contract.getId().toString(),
                "no", contract.getNo(),
                "partnerId", contract.getPartnerId().toString(),
                "branchId", contract.getBranchId().toString(),
                "currency", contract.getCurrency(),
                "totalValue", contract.getTotalValue().toPlainString(),
                // Rỗng khi không cần Giám đốc: Map.of không nhận null.
                "requiredRole", decision.requiredRole() == null ? "" : decision.requiredRole()));
    }

    private ContractApproval pendingApproval(Contract contract) {
        return approvals.findTopByContractIdOrderBySubmissionNoDesc(contract.getId())
                .filter(ContractApproval::isPending)
                .orElseThrow(() -> new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                        "Hợp đồng không có lần nộp đang chờ duyệt"));
    }

    private void checkScope(AccessContext ctx, UUID branchId, UUID partnerId, String currency) {
        if (ctx.realm() == vn.xnk.common.security.Realm.INTERNAL && !ctx.branchIds().contains(branchId)) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy chi nhánh");
        }
        if (!ctx.partnerIds().isEmpty() && !ctx.partnerIds().contains(partnerId)) {
            throw new ApiException(ErrorCode.SCOPE_PARTNER_DENIED, "Đối tác nằm ngoài phạm vi của người dùng")
                    .withFieldError("partnerId", "Đối tác nằm ngoài phạm vi");
        }
        if (!ctx.currencies().isEmpty() && !ctx.currencies().contains(currency)) {
            throw new ApiException(ErrorCode.SCOPE_CURRENCY_DENIED, "Đồng tiền " + currency + " nằm ngoài phạm vi")
                    .withFieldError("currency", "Đồng tiền nằm ngoài phạm vi");
        }
    }

    private void requireActivePartner(UUID partnerId) {
        partners.findById(partnerId)
                .filter(p -> "ACTIVE".equals(p.getStatus()))
                .orElseThrow(() -> invalid("partnerId", "Đối tác không tồn tại hoặc không còn hoạt động"));
    }

    private static BigDecimal parseValue(String raw) {
        BigDecimal value;
        try {
            value = new BigDecimal(raw).setScale(4, RoundingMode.HALF_UP);
        } catch (NumberFormatException ex) {
            throw invalid("totalValue", "Giá trị không phải số hợp lệ");
        }
        if (value.signum() <= 0) {
            throw invalid("totalValue", "Giá trị hợp đồng phải lớn hơn 0");
        }
        return value;
    }

    private static void validateDates(LocalDate validFrom, LocalDate validTo) {
        if (validFrom != null && validTo != null && validTo.isBefore(validFrom)) {
            throw invalid("validTo", "Ngày hết hiệu lực phải không trước ngày bắt đầu");
        }
    }

    private String nextNo() {
        Long seq = jdbc.queryForObject("SELECT nextval('contract_no_seq')", Long.class);
        return String.format("HD-%d-%06d", Year.now(clock).getValue(), seq == null ? 0 : seq);
    }

    private static void checkVersion(Contract contract, long expectedVersion) {
        if (contract.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
    }

    private ContractView view(Contract c) {
        boolean director = approvals.findTopByContractIdOrderBySubmissionNoDesc(c.getId())
                .map(a -> a.getRequiredRole() != null)
                .orElse(false);
        return new ContractView(c.getId(), c.getNo(), c.getPartnerId(), c.getBranchId(), c.getDirection(),
                c.getIncoterm(), c.getIncotermPlace(), c.getCurrency(), c.getTotalValue().toPlainString(),
                c.getSignedDate(), c.getValidFrom(), c.getValidTo(), PaymentTerms.view(c.getPaymentTerms()),
                c.getStatus(), director, c.getSubmittedBy(), c.getApprovedBy(), c.getRejectReason(), c.getVersion());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
