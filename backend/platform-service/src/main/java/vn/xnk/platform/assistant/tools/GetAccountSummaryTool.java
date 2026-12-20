package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Tổng hợp công nợ phải thu (AR) hoặc phải trả (AP), có thể tính đến một ngày. */
@Component
public class GetAccountSummaryTool extends ReadOnlyGetTool {

    public GetAccountSummaryTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("get_account_summary", "Tổng hợp công nợ phải thu (AR) hoặc phải trả (AP), có thể tính đến một ngày.", client, mapper, props.financeBaseUrl(), "/api/finance/v1/account-items/summary", List.of(
                Param.enumOf("kind", "Loại công nợ: AR (phải thu) hoặc AP (phải trả)", List.of("AR", "AP")),
                Param.of("asOf", "Tính đến ngày (yyyy-MM-dd)", Kind.DATE, false)), false);
    }
}
