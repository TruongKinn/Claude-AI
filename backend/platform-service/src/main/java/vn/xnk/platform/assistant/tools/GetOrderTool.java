package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Xem chi tiết một đơn hàng theo id (UUID). */
@Component
public class GetOrderTool extends ReadOnlyGetTool {

    public GetOrderTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("get_order", "Xem chi tiết một đơn hàng theo id (UUID).", client, mapper, props.tradeBaseUrl(), "/api/trade/v1/orders/{id}", List.of(), false);
    }
}
