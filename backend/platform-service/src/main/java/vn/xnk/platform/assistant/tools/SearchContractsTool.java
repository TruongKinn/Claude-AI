package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Tìm hợp đồng (lọc theo trạng thái, đối tác, chiều, tiền tệ, ngày ký). Chỉ trả tối đa 20 bản ghi. */
@Component
public class SearchContractsTool extends ReadOnlyGetTool {

    public SearchContractsTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("search_contracts", "Tìm hợp đồng (lọc theo trạng thái, đối tác, chiều, tiền tệ, ngày ký). Chỉ trả tối đa 20 bản ghi.", client, mapper, props.tradeBaseUrl(), "/api/trade/v1/contracts", List.of(
                Param.enumOf("status", "Trạng thái hợp đồng", List.of("DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED", "CANCELLED", "CLOSED")),
                Param.of("partnerId", "Mã đối tác (UUID)", Kind.UUID, false),
                Param.enumOf("direction", "Chiều: IMPORT (nhập) hoặc EXPORT (xuất)", List.of("IMPORT", "EXPORT")),
                Param.of("currency", "Mã tiền tệ, ví dụ USD", Kind.CURRENCY, false),
                Param.of("signedDateFrom", "Ngày ký từ (yyyy-MM-dd)", Kind.DATE, false),
                Param.of("signedDateTo", "Ngày ký đến (yyyy-MM-dd)", Kind.DATE, false)), true);
    }
}
