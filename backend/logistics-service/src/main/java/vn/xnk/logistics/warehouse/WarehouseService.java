package vn.xnk.logistics.warehouse;

import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.logistics.warehouse.WarehouseDtos.View;
import vn.xnk.logistics.warehouse.WarehouseDtos.Write;

/** Danh mục kho theo chi nhánh trong phạm vi (logistics-service.yaml, /warehouses). */
@Service
public class WarehouseService {

    static final int MAX_SIZE = 200;

    private final WarehouseRepository warehouses;

    public WarehouseService(WarehouseRepository warehouses) {
        this.warehouses = warehouses;
    }

    @Transactional(readOnly = true)
    public OffsetPage<View> list(AccessContext ctx, int page, int size) {
        if (page < 0 || size < 1 || size > MAX_SIZE) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "page phải không âm và size nằm trong khoảng 1 đến "
                    + MAX_SIZE);
        }
        Page<Warehouse> result = warehouses.findAllScoped(ctx,
                PageRequest.of(page, size, Sort.by("code").and(Sort.by("id"))));
        List<View> items = result.getContent().stream().map(WarehouseService::toView).toList();
        return new OffsetPage<>(items, page, size, result.getTotalElements());
    }

    /**
     * Mở kho mới. Chi nhánh ngoài phạm vi trả 404, không để lộ sự tồn tại của chi nhánh đó (FR-004).
     */
    @Transactional
    @Audited(action = "warehouse.create", entityType = "Warehouse")
    public View create(AccessContext ctx, UUID id, Write cmd) {
        if (!ScopeSpecifications.allows(ctx, cmd.branchId(), null, null)) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy chi nhánh");
        }
        if (warehouses.existsByBranchIdAndCode(cmd.branchId(), cmd.code())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("code", "Mã kho đã tồn tại trong chi nhánh");
        }
        WarehouseStatus status = cmd.status() == null ? WarehouseStatus.ACTIVE : cmd.status();
        Warehouse warehouse = new Warehouse(id, cmd.branchId(), cmd.code().strip(), cmd.name().strip(), status,
                ctx.userId());
        warehouses.saveAndFlush(warehouse);
        return toView(warehouse);
    }

    static View toView(Warehouse w) {
        return new View(w.getId(), w.getBranchId(), w.getCode(), w.getName(), w.getStatus(), w.getVersion());
    }
}
