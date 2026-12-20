package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Tra tỷ giá áp dụng cho một đồng tiền vào một ngày. */
@Component
public class LookupExchangeRateTool extends ReadOnlyGetTool {

    public LookupExchangeRateTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("lookup_exchange_rate", "Tra tỷ giá áp dụng cho một đồng tiền vào một ngày.", client, mapper, props.financeBaseUrl(), "/api/finance/v1/exchange-rates/lookup", List.of(
                Param.of("currency", "Mã tiền tệ, ví dụ USD", Kind.CURRENCY, true),
                Param.of("date", "Ngày tra (yyyy-MM-dd)", Kind.DATE, true)), false);
    }
}
