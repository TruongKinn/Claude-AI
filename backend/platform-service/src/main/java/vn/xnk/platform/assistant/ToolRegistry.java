package vn.xnk.platform.assistant;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

/** Danh sách công cụ đã đăng ký; chỉ công cụ có trong đây mới được thực thi. */
@Component
public class ToolRegistry {

    private final Map<String, AssistantTool> tools = new LinkedHashMap<>();

    public ToolRegistry(List<AssistantTool> tools) {
        for (AssistantTool tool : tools) {
            if (this.tools.putIfAbsent(tool.name(), tool) != null) {
                throw new IllegalStateException("Trùng tên công cụ: " + tool.name());
            }
        }
    }

    public List<ToolSpec> specs() {
        return tools.values().stream()
                .map(t -> new ToolSpec(t.name(), t.description(), t.inputSchema()))
                .toList();
    }

    public Optional<AssistantTool> find(String name) {
        return Optional.ofNullable(name == null ? null : tools.get(name));
    }
}
