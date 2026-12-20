package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.HashSet;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;
import vn.xnk.platform.assistant.tools.AssistantTools;

class ToolRegistryTest {

    private static ToolRegistry registry() {
        AssistantProperties props = new AssistantProperties("k", "m", "http://c", 5, 8000, 20, 4000,
                "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gk", "gm", "http://g", "");
        return new ToolRegistry(AssistantTools.all(Mockito.mock(DownstreamClient.class), props, new ObjectMapper()));
    }

    @Test
    void unknownToolIsNotFound() {
        assertThat(registry().find("không_tồn_tại")).isEmpty();
    }

    @Test
    void hasTenUniquelyNamedTools() {
        List<ToolSpec> specs = registry().specs();
        assertThat(specs).hasSize(10);
        assertThat(new HashSet<>(specs.stream().map(ToolSpec::name).toList())).hasSize(10);
        assertThat(registry().find("search_orders")).isPresent();
    }
}
