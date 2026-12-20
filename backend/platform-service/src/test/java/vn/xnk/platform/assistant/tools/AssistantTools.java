package vn.xnk.platform.assistant.tools;

import java.util.List;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.AssistantTool;
import vn.xnk.platform.assistant.DownstreamClient;

/** Fixture kiểm thử: tạo đủ mười công cụ chỉ đọc mà không cần Spring. */
public final class AssistantTools {

    private AssistantTools() {
    }

    public static List<AssistantTool> all(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        return List.of(
                new SearchContractsTool(client, props, mapper),
                new GetContractTool(client, props, mapper),
                new SearchOrdersTool(client, props, mapper),
                new GetOrderTool(client, props, mapper),
                new GetAccountSummaryTool(client, props, mapper),
                new LookupExchangeRateTool(client, props, mapper),
                new SearchShipmentsTool(client, props, mapper),
                new GetShipmentTool(client, props, mapper),
                new SearchProductsTool(client, props, mapper),
                new DraftOrderTool(client, props, mapper));
    }
}
