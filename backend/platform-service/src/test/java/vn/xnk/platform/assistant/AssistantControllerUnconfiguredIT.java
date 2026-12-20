package vn.xnk.platform.assistant;

import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/** Khóa API rỗng và ModelClient thật: endpoint trả 503 (không lộ chi tiết, không 500). */
@TestPropertySource(properties = "xnk.assistant.api-key=")
class AssistantControllerUnconfiguredIT extends AbstractPlatformIT {

    @Test
    void blankApiKeyIs503() throws Exception {
        String sub = "sub-assistant-nokey-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of("report:view"), Set.of(Ids.newUuidV7())));
        assertStatus(call(MockMvcRequestBuilders.post("/api/platform/v1/assistant/chat")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"messages\":[{\"role\":\"user\",\"content\":\"xin chào\"}]}"), bearer(sub)), 503);
    }
}
