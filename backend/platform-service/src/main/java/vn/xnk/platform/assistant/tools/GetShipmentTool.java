package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Xem chi tiết một lô hàng theo id (UUID). */
@Component
public class GetShipmentTool extends ReadOnlyGetTool {

    public GetShipmentTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("get_shipment", "Xem chi tiết một lô hàng theo id (UUID).", client, mapper, props.logisticsBaseUrl(), "/api/logistics/v1/shipments/{id}", List.of(), false);
    }
}
