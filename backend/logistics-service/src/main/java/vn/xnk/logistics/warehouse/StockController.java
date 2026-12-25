package vn.xnk.logistics.warehouse;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.CursorPage;
import vn.xnk.logistics.warehouse.StockDtos.BalanceView;
import vn.xnk.logistics.warehouse.StockDtos.MovementView;
import vn.xnk.logistics.warehouse.StockDtos.MovementWrite;

/** Biến động và tồn kho theo logistics-service.yaml, phần /stock-movements và /stock-balances. */
@RestController
@RequestMapping("/api/logistics/v1")
public class StockController {

    private final StockService stock;
    private final AccessContextResolver resolver;

    public StockController(StockService stock, AccessContextResolver resolver) {
        this.stock = stock;
        this.resolver = resolver;
    }

    @GetMapping("/stock-movements")
    @RequiresPermission("stock:read")
    public CursorPage<MovementView> listStockMovements(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) UUID warehouseId,
            @RequestParam(required = false) UUID productId,
            @RequestParam(required = false) StockMovementType type,
            @RequestParam(required = false) UUID branchId) {
        return stock.listMovements(resolver.current(), warehouseId, productId, type, branchId, cursor,
                CursorPage.normalizeLimit(limit));
    }

    @PostMapping("/stock-movements")
    @RequiresPermission("stock:move")
    public ResponseEntity<MovementView> createStockMovement(@Valid @RequestBody MovementWrite body) {
        UUID id = Ids.newUuidV7();
        MovementView created = stock.move(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/logistics/v1/stock-movements/" + id)).body(created);
    }

    @GetMapping("/stock-balances")
    @RequiresPermission("stock:read")
    public CursorPage<BalanceView> listStockBalances(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) UUID warehouseId,
            @RequestParam(required = false) UUID productId,
            @RequestParam(required = false) UUID branchId) {
        return stock.listBalances(resolver.current(), warehouseId, productId, branchId, cursor,
                CursorPage.normalizeLimit(limit));
    }
}
