package vn.xnk.logistics.shipment;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.shipment.ShipmentDtos.Container;

/** Quy tắc container trong một lô hàng: số không rỗng và duy nhất (logistics-service.yaml, containers). */
public final class ContainerRules {

    private ContainerRules() {
    }

    /** So khớp không phân biệt hoa thường và bỏ khoảng trắng đầu cuối. Ném 422 kèm lỗi theo từng dòng. */
    public static void requireUnique(List<Container> containers) {
        Set<String> seen = new HashSet<>();
        ApiException error = new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ");
        boolean failed = false;
        for (int i = 0; i < containers.size(); i++) {
            Container container = containers.get(i);
            String no = normalize(container == null ? null : container.containerNo());
            String field = "containers[" + i + "].containerNo";
            if (no.isEmpty()) {
                error.withFieldError(field, "Số container không được để trống");
                failed = true;
            } else if (!seen.add(no)) {
                error.withFieldError(field, "Số container bị trùng trong lô hàng");
                failed = true;
            }
        }
        if (failed) {
            throw error;
        }
    }

    static String normalize(String containerNo) {
        return containerNo == null ? "" : containerNo.strip().toUpperCase(Locale.ROOT);
    }
}
