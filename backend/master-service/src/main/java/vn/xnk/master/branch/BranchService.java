package vn.xnk.master.branch;

import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.master.branch.BranchDtos.BranchView;
import vn.xnk.master.branch.BranchDtos.BranchWrite;
import vn.xnk.master.common.ActiveStatus;
import vn.xnk.master.common.MasterEventPublisher;

/** Chi nhánh. Người dùng chỉ thấy chi nhánh trong phạm vi (FR-017, ScopeSpecifications). */
@Service
public class BranchService {

    private final BranchRepository branches;
    private final MasterEventPublisher events;

    public BranchService(BranchRepository branches, MasterEventPublisher events) {
        this.branches = branches;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public OffsetPage<BranchView> list(AccessContext ctx, int page, int size) {
        var pageable = PageRequest.of(page, size, Sort.by("code"));
        var result = canManageAllBranches(ctx)
                ? branches.findAll(pageable)
                : branches.findAllScoped(ctx, pageable);
        return new OffsetPage<>(result.getContent().stream().map(BranchService::toView).toList(), page, size,
                result.getTotalElements());
    }

    @Transactional
    @Audited(action = "branch.create", entityType = "Branch")
    public BranchView create(UUID id, BranchWrite cmd) {
        if (branches.existsByCode(cmd.code())) {
            throw invalid("code", "Mã chi nhánh đã tồn tại");
        }
        Branch branch = new Branch(id, cmd.code(), cmd.name(), validZone(cmd.timezone()),
                cmd.status() == null ? ActiveStatus.ACTIVE : cmd.status());
        if (cmd.countryCode() != null) {
            branch.changeCountry(cmd.countryCode());
        }
        branches.saveAndFlush(branch);
        publishChanged(branch);
        return toView(branch);
    }

    @Transactional
    @Audited(action = "branch.update", entityType = "Branch")
    public BranchView update(AccessContext ctx, UUID id, long expectedVersion, BranchWrite cmd) {
        Optional<Branch> found = canManageAllBranches(ctx)
                ? branches.findById(id)
                : branches.findScopedById(id, ctx);
        Branch branch = found
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy chi nhánh"));
        if (branch.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
        if (!branch.getCode().equals(cmd.code())) {
            throw invalid("code", "Mã chi nhánh không được đổi");
        }
        branch.update(cmd.name(), validZone(cmd.timezone()),
                cmd.status() == null ? branch.getStatus() : cmd.status());
        if (cmd.countryCode() != null) {
            branch.changeCountry(cmd.countryCode());
        }
        branches.saveAndFlush(branch);
        publishChanged(branch);
        return toView(branch);
    }

    /**
     * Người có {@code branch:manage} (Quản trị nội bộ) quản lý danh mục chi nhánh toàn hệ thống nên thấy mọi chi nhánh,
     * kể cả chi nhánh vừa tạo mà phạm vi chi nhánh của tài khoản chưa bao gồm.
     */
    static boolean canManageAllBranches(AccessContext ctx) {
        return ctx.realm() == Realm.INTERNAL && ctx.hasPermission("branch:manage");
    }

    static BranchView toView(Branch branch) {
        return new BranchView(branch.getId(), branch.getCode(), branch.getName(), branch.getTimezone(),
                branch.getStatus(), branch.getVersion(), branch.getCountryCode());
    }

    private void publishChanged(Branch branch) {
        events.publish("branch.changed", "Branch", branch.getId(), Map.of(
                "branchId", branch.getId().toString(),
                "code", branch.getCode(),
                "name", branch.getName(),
                "timezone", branch.getTimezone(),
                "status", branch.getStatus().name()));
    }

    private static String validZone(String timezone) {
        try {
            return ZoneId.of(timezone).getId();
        } catch (DateTimeException ex) {
            throw invalid("timezone", "Múi giờ không hợp lệ: " + timezone);
        }
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
