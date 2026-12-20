package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;

class AssistantPropertiesTest {

    @Test
    void toStringMasksApiKey() {
        AssistantProperties props = new AssistantProperties("sk-ant-very-secret", "m", "http://c", 5, 8000, 20, 4000,
                "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gemini-secret-key", "gm", "http://g", "");

        assertThat(props.toString()).contains("apiKey=***").doesNotContain("sk-ant-very-secret")
                .contains("geminiApiKey=***").doesNotContain("gemini-secret-key");
    }
}
