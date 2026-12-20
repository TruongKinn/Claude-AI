package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Tìm lô hàng (lọc theo trạng thái, đơn hàng, phương thức vận chuyển). Chỉ trả tối đa 20 bản ghi. */
@Component
public class SearchShipmentsTool extends ReadOnlyGetTool {

    public SearchShipmentsTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("search_shipments", "Tìm lô hàng (lọc theo trạng thái, đơn hàng, phương thức vận chuyển). Chỉ trả tối đa 20 bản ghi.", client, mapper, props.logisticsBaseUrl(), "/api/logistics/v1/shipments", List.of(
                Param.enumOf("status", "Trạng thái lô hàng", List.of("PLANNED", "BOOKED", "IN_TRANSIT", "ARRIVED", "CUSTOMS_CLEARANCE", "DELIVERED", "CLOSED", "CANCELLED")),
                Param.of("orderId", "Mã đơn hàng (UUID)", Kind.UUID, false),
                Param.enumOf("mode", "Phương thức: SEA (đường biển) hoặc AIR (hàng không)", List.of("SEA", "AIR"))), true);
    }
}
