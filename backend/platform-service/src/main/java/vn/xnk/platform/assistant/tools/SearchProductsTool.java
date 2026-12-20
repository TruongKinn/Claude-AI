package vn.xnk.platform.assistant.tools;

import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;

/** Tra cứu sản phẩm (theo từ khóa hoặc mã HS) để lấy productId khi soạn nháp đơn. Chỉ đọc, tối đa 20 bản ghi. */
@Component
public class SearchProductsTool extends ReadOnlyGetTool {

    public SearchProductsTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        super("search_products", "Tìm sản phẩm theo từ khóa (tên, SKU) hoặc mã HS để lấy productId. Chỉ trả tối đa 20 bản ghi.", client, mapper, props.masterBaseUrl(), "/api/master/v1/products", List.of(
                Param.of("q", "Từ khóa tên hoặc SKU", Kind.TEXT, false),
                Param.of("hsCode", "Mã HS", Kind.TEXT, false)), true);
    }
}
