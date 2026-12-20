package vn.xnk.platform.assistant;

import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.ModelTypes.ProviderInfo;

/**
 * Danh sách nhà cung cấp model và cách chọn: nhà cung cấp khả dụng khi có khóa API. Thứ tự cố định
 * {@code claude}, {@code gemini}, rồi các mã khác theo tên.
 */
@Component
public class ModelClientRegistry {

    private static final List<String> ORDER = List.of("claude", "gemini");

    private final List<ModelClient> all;
    private final AssistantProperties properties;

    public ModelClientRegistry(List<ModelClient> clients, AssistantProperties properties) {
        this.all = List.copyOf(clients);
        this.properties = properties;
    }

    /** Sắp xếp mỗi lần dùng (không lúc khởi tạo) để mã nhà cung cấp luôn đọc từ client hiện tại. */
    private List<ModelClient> clients() {
        return all.stream().sorted(Comparator
                .comparingInt((ModelClient c) -> rank(c.id()))
                .thenComparing(ModelClient::id)).toList();
    }

    private static int rank(String id) {
        int index = ORDER.indexOf(id);
        return index < 0 ? ORDER.size() : index;
    }

    public List<ProviderInfo> providers() {
        return clients().stream()
                .map(c -> new ProviderInfo(c.id(), c.label(), c.modelName(), c.configured()))
                .toList();
    }

    /** Mã nhà cung cấp mặc định; null nếu chưa nhà cung cấp nào có khóa. */
    public String defaultProviderId() {
        String configured = properties.defaultProvider();
        if (configured != null && !configured.isBlank()) {
            boolean usable = clients().stream().anyMatch(c -> c.id().equals(configured.trim()) && c.configured());
            if (usable) {
                return configured.trim();
            }
        }
        return clients().stream().filter(ModelClient::configured).map(ModelClient::id).findFirst().orElse(null);
    }

    /**
     * Chọn client theo yêu cầu; không gọi mạng.
     *
     * @param requested mã nhà cung cấp; null hoặc rỗng thì dùng mặc định
     * @throws ApiException DEPENDENCY_UNAVAILABLE khi không có nhà cung cấp nào khả dụng; BAD_REQUEST khi mã lạ
     *                      hoặc nhà cung cấp chưa có khóa
     */
    public ModelClient resolve(String requested) {
        if (requested == null || requested.isBlank()) {
            String id = defaultProviderId();
            if (id == null) {
                throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI chưa được cấu hình");
            }
            return find(id);
        }
        ModelClient client = find(requested.trim());
        if (client == null || !client.configured()) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Nhà cung cấp không tồn tại hoặc chưa có khóa API");
        }
        return client;
    }

    private ModelClient find(String id) {
        return all.stream().filter(c -> c.id().equals(id)).findFirst().orElse(null);
    }
}
