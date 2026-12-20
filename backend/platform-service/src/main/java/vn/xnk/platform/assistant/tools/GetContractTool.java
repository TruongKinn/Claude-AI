package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Xem chi tiết một hợp đồng theo id (UUID). */
@Component
public class GetContractTool extends ReadOnlyGetTool {

    public GetContractTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("get_contract", "Xem chi tiết một hợp đồng theo id (UUID).", client, mapper, props.tradeBaseUrl(), "/api/trade/v1/contracts/{id}", List.of(), false);
    }
}
