package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/** Cả hai khóa API rỗng, ModelClient thật: chat trả 503 (không lộ chi tiết, không 500); danh sách nhà cung cấp đều không khả dụng. */
@TestPropertySource(properties = {"xnk.assistant.api-key=", "xnk.assistant.gemini-api-key=",
        "xnk.assistant.default-provider="})
class AssistantControllerUnconfiguredIT extends AbstractPlatformIT {

    private static final String CHAT = "/api/platform/v1/assistant/chat";

    private String internal() {
        String sub = "sub-assistant-nokey-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of("report:view"), Set.of(Ids.newUuidV7())));
        return bearer(sub);
    }

    private MvcResult chat(String body) throws Exception {
        return call(MockMvcRequestBuilders.post(CHAT).contentType(MediaType.APPLICATION_JSON).content(body),
                internal());
    }

    @Test
    void blankApiKeyIs503() throws Exception {
        assertStatus(chat("{\"messages\":[{\"role\":\"user\",\"content\":\"xin chào\"}]}"), 503);
    }

    @Test
    void explicitProviderWithoutKeyIs400NotCalled() throws Exception {
        assertStatus(chat("{\"provider\":\"gemini\",\"messages\":[{\"role\":\"user\",\"content\":\"xin chào\"}]}"),
                400);
    }

    @Test
    void providersAreAllUnavailableWithNullDefault() throws Exception {
        MvcResult result = call(MockMvcRequestBuilders.get("/api/platform/v1/assistant/providers"), internal());

        assertStatus(result, 200);
        JsonNode json = JSON.readTree(result.getResponse().getContentAsString());
        assertThat(json.path("defaultProvider").isNull()).isTrue();
        assertThat(json.path("providers")).hasSize(2);
        json.path("providers").forEach(p -> assertThat(p.path("available").asBoolean()).isFalse());
    }
}
