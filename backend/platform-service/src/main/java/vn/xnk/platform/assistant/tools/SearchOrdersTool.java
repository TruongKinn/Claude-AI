package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Tìm đơn hàng (lọc theo trạng thái, hợp đồng, đối tác, chiều, ngày đặt). Chỉ trả tối đa 20 bản ghi. */
@Component
public class SearchOrdersTool extends ReadOnlyGetTool {

    public SearchOrdersTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("search_orders", "Tìm đơn hàng (lọc theo trạng thái, hợp đồng, đối tác, chiều, ngày đặt). Chỉ trả tối đa 20 bản ghi.", client, mapper, props.tradeBaseUrl(), "/api/trade/v1/orders", List.of(
                Param.enumOf("status", "Trạng thái đơn hàng", List.of("DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "IN_FULFILLMENT", "COMPLETED", "CANCELLED")),
                Param.of("contractId", "Mã hợp đồng (UUID)", Kind.UUID, false),
                Param.of("partnerId", "Mã đối tác (UUID)", Kind.UUID, false),
                Param.enumOf("direction", "Chiều: IMPORT (nhập) hoặc EXPORT (xuất)", List.of("IMPORT", "EXPORT")),
                Param.of("orderDateFrom", "Ngày đặt từ (yyyy-MM-dd)", Kind.DATE, false),
                Param.of("orderDateTo", "Ngày đặt đến (yyyy-MM-dd)", Kind.DATE, false)), true);
    }
}
