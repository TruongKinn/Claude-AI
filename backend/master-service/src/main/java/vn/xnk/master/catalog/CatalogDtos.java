package vn.xnk.master.catalog;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import vn.xnk.master.common.ActiveStatus;

/** Hình dạng JSON của sản phẩm, mã HS và đồng tiền (master-service.yaml). */
public final class CatalogDtos {

    private CatalogDtos() {
    }

    public record ProductWrite(
            @NotBlank @Size(max = 50) String sku,
            @NotBlank @Size(max = 200) String name,
            @NotBlank @Size(max = 20) String unit,
            @NotBlank @Size(max = 20) String hsCode,
            ActiveStatus status) {
    }

    public record ProductView(UUID id, String sku, String name, String unit, String hsCode, ActiveStatus status,
            long version) {
    }

    public record HsCodeView(String code, String description) {
    }

    public record CurrencyView(String code, String name, int scale) {
    }
}
