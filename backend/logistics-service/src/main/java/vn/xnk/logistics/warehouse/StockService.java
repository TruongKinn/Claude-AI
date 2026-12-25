package vn.xnk.logistics.warehouse;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.shipment.Shipment;
import vn.xnk.logistics.shipment.ShipmentRepository;
import vn.xnk.logistics.shipment.ShipmentStateMachine;
import vn.xnk.logistics.warehouse.StockDtos.BalanceView;
import vn.xnk.logistics.warehouse.StockDtos.MovementView;
import vn.xnk.logistics.warehouse.StockDtos.MovementWrite;

/**
 * Biến động và tồn kho (FR-017). Movement và balance cùng một transaction: nếu xuất vượt tồn, cả hai đều được hoàn
 * tác. Nhập chỉ từ lô hàng đã ARRIVED trở đi và kho phải cùng chi nhánh với lô hàng.
 */
@Service
public class StockService {

    private final WarehouseRepository warehouses;
    private final ShipmentRepository shipments;
    private final StockBalanceRepository balances;
    private final StockMovementRepository movements;

    public StockService(WarehouseRepository warehouses, ShipmentRepository shipments,
            StockBalanceRepository balances, StockMovementRepository movements) {
        this.warehouses = warehouses;
        this.shipments = shipments;
        this.balances = balances;
        this.movements = movements;
    }

    @Transactional
    @Audited(action = "stock.move", entityType = "StockMovement")
    public MovementView move(AccessContext ctx, UUID id, MovementWrite cmd) {
        Warehouse warehouse = warehouses.findScopedById(cmd.warehouseId(), ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy kho"));
        requireValidQuantity(cmd);
        Shipment shipment = null;
        if (cmd.shipmentId() != null) {
            shipment = shipments.findScopedById(cmd.shipmentId(), ctx)
                    .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy lô hàng"));
        }
        if (cmd.type() == StockMovementType.IN) {
            requireReceivable(shipment, warehouse);
        }

        BigDecimal delta = cmd.type() == StockMovementType.OUT ? cmd.quantity().negate() : cmd.quantity();
        Instant now = Instant.now();
        balances.insertIfAbsent(warehouse.getId(), cmd.productId(), warehouse.getBranchId());
        if (balances.applyDelta(warehouse.getId(), cmd.productId(), delta, now) == 0) {
            throw new InsufficientStockException("Tồn kho không đủ cho lượng xuất yêu cầu");
        }
        StockMovement movement = new StockMovement(id, warehouse.getId(), warehouse.getBranchId(), cmd.productId(),
                shipment == null ? null : shipment.getId(), cmd.type(), cmd.quantity(),
                trim(cmd.reference()), now, ctx.userId());
        movements.saveAndFlush(movement);
        return toView(movement);
    }

    @Transactional(readOnly = true)
    public CursorPage<MovementView> listMovements(AccessContext ctx, UUID warehouseId, UUID productId,
            StockMovementType type, UUID branchId, String cursor, int limit) {
        Specification<StockMovement> spec = ScopeSpecifications.<StockMovement>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(branchId))
                .and((root, query, cb) -> cursor == null || cursor.isBlank()
                        ? cb.conjunction()
                        : cb.greaterThan(root.get("id"), CursorCodec.decode(cursor).id()));
        if (warehouseId != null) {
            requireWarehouseInScope(ctx, warehouseId);
            spec = spec.and((root, query, cb) -> cb.equal(root.get("warehouseId"), warehouseId));
        }
        if (productId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("productId"), productId));
        }
        if (type != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("type"), type));
        }
        List<StockMovement> fetched = movements.findAll(spec, PageRequest.of(0, limit + 1, Sort.by("id")))
                .getContent();
        CursorPage<StockMovement> page = CursorPage.of(fetched, limit,
                m -> CursorCodec.encode(m.getId().toString(), m.getId()));
        return new CursorPage<>(page.items().stream().map(StockService::toView).toList(), page.nextCursor());
    }

    @Transactional(readOnly = true)
    public CursorPage<BalanceView> listBalances(AccessContext ctx, UUID warehouseId, UUID productId, UUID branchId,
            String cursor, int limit) {
        Specification<StockBalance> spec = ScopeSpecifications.<StockBalance>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(branchId));
        if (cursor != null && !cursor.isBlank()) {
            CursorCodec.Position after = CursorCodec.decode(cursor);
            // Vị trí = (warehouseId ở sortValue, productId ở id), sắp xếp theo cặp khóa.
            UUID afterWarehouse = UUID.fromString(after.sortValue());
            UUID afterProduct = after.id();
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.greaterThan(root.get("warehouseId"), afterWarehouse),
                    cb.and(cb.equal(root.get("warehouseId"), afterWarehouse),
                            cb.greaterThan(root.get("productId"), afterProduct))));
        }
        if (warehouseId != null) {
            requireWarehouseInScope(ctx, warehouseId);
            spec = spec.and((root, query, cb) -> cb.equal(root.get("warehouseId"), warehouseId));
        }
        if (productId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("productId"), productId));
        }
        List<StockBalance> fetched = balances.findAll(spec,
                PageRequest.of(0, limit + 1, Sort.by("warehouseId").and(Sort.by("productId")))).getContent();
        CursorPage<StockBalance> page = CursorPage.of(fetched, limit,
                b -> CursorCodec.encode(b.getWarehouseId().toString(), b.getProductId()));
        return new CursorPage<>(page.items().stream()
                .map(b -> new BalanceView(b.getWarehouseId(), b.getProductId(), b.getQuantity().toPlainString()))
                .toList(), page.nextCursor());
    }

    /** Lọc theo kho ngoài phạm vi trả 404, không trả danh sách rỗng (FR-004, FR-025). */
    private void requireWarehouseInScope(AccessContext ctx, UUID warehouseId) {
        warehouses.findScopedById(warehouseId, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy kho"));
    }

    private static void requireValidQuantity(MovementWrite cmd) {
        BigDecimal q = cmd.quantity();
        ApiException error = new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ");
        boolean invalid = false;
        if (q.stripTrailingZeros().scale() > 4) {
            error.withFieldError("quantity", "Số lượng tối đa 4 chữ số thập phân");
            invalid = true;
        } else if (cmd.type() == StockMovementType.ADJUST ? q.signum() == 0 : q.signum() <= 0) {
            error.withFieldError("quantity", cmd.type() == StockMovementType.ADJUST
                    ? "Điều chỉnh phải khác 0" : "Số lượng nhập hoặc xuất phải dương");
            invalid = true;
        }
        if (invalid) {
            throw error;
        }
    }

    private static void requireReceivable(Shipment shipment, Warehouse warehouse) {
        if (shipment == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("shipmentId", "Nhập kho phải gắn với lô hàng");
        }
        if (!ShipmentStateMachine.isReceivable(shipment.getStatus())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("shipmentId", "Chỉ nhập kho khi lô hàng đã ARRIVED trở đi");
        }
        if (!shipment.getBranchId().equals(warehouse.getBranchId())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("warehouseId", "Kho phải cùng chi nhánh với lô hàng");
        }
    }

    private static MovementView toView(StockMovement m) {
        return new MovementView(m.getId(), m.getWarehouseId(), m.getProductId(), m.getShipmentId(), m.getType(),
                m.getQuantity().toPlainString(), m.getReference(), m.getOccurredAt(), m.getCreatedBy());
    }

    private static String trim(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
