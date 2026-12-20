package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.ModelTypes.ModelMessage;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

class ModelClientRegistryTest {

    private record Fake(String id, boolean configured) implements ModelClient {
        public String label() {
            return id.toUpperCase();
        }

        public String modelName() {
            return "m-" + id;
        }

        public ModelReply complete(String system, List<ModelMessage> messages, List<ToolSpec> tools) {
            return null;
        }
    }

    private static AssistantProperties props(String defaultProvider) {
        return new AssistantProperties("k", "m", "http://c", 5, 8000, 20, 4000, "http://trade", "http://finance",
                "http://logistics", Duration.ofSeconds(60), "g", "gm", "http://g", defaultProvider);
    }

    private static ModelClientRegistry registry(String defaultProvider, ModelClient... clients) {
        return new ModelClientRegistry(List.of(clients), props(defaultProvider));
    }

    @Test
    void providersAreOrderedClaudeGeminiThenOthersByName() {
        ModelClientRegistry reg = registry("", new Fake("zeta", true), new Fake("gemini", false),
                new Fake("alpha", true), new Fake("claude", true));

        assertThat(reg.providers()).extracting(ModelTypes.ProviderInfo::id)
                .containsExactly("claude", "gemini", "alpha", "zeta");
        assertThat(reg.providers().get(1)).isEqualTo(new ModelTypes.ProviderInfo("gemini", "GEMINI", "m-gemini", false));
    }

    @Test
    void defaultIsConfiguredDefaultProviderWhenAvailable() {
        ModelClientRegistry reg = registry("gemini", new Fake("claude", true), new Fake("gemini", true));
        assertThat(reg.defaultProviderId()).isEqualTo("gemini");
        assertThat(reg.resolve(null).id()).isEqualTo("gemini");
    }

    @Test
    void defaultFallsBackToFirstAvailableInOrder() {
        assertThat(registry("gemini", new Fake("claude", true), new Fake("gemini", false)).defaultProviderId())
                .isEqualTo("claude");
        assertThat(registry("", new Fake("claude", false), new Fake("gemini", true)).defaultProviderId())
                .isEqualTo("gemini");
        assertThat(registry(null, new Fake("claude", true), new Fake("gemini", true)).defaultProviderId())
                .isEqualTo("claude");
    }

    @Test
    void noAvailableProviderGivesNullDefaultAnd503() {
        ModelClientRegistry reg = registry("", new Fake("claude", false), new Fake("gemini", false));
        assertThat(reg.defaultProviderId()).isNull();
        assertThatThrownBy(() -> reg.resolve(null)).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
        assertThatThrownBy(() -> reg.resolve(" ")).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
    }

    @Test
    void resolveExplicitProvider() {
        ModelClientRegistry reg = registry("", new Fake("claude", true), new Fake("gemini", true));
        assertThat(reg.resolve("gemini").id()).isEqualTo("gemini");
    }

    @Test
    void unknownOrUnconfiguredProviderIsBadRequest() {
        ModelClientRegistry reg = registry("", new Fake("claude", true), new Fake("gemini", false));
        for (String requested : List.of("gemini", "gpt")) {
            assertThatThrownBy(() -> reg.resolve(requested)).isInstanceOfSatisfying(ApiException.class,
                    ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.BAD_REQUEST));
        }
    }
}
