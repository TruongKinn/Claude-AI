package vn.xnk.platform.documentcheck;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/** Công tắc bật nhưng không nhà cung cấp nào có khóa: coi như tắt. Công tắc tắt được kiểm ở ma trận phân quyền. */
@TestPropertySource(properties = {"xnk.document-check.enabled=true", "xnk.assistant.api-key=",
        "xnk.assistant.gemini-api-key="})
class DocumentCheckDisabledIT extends AbstractPlatformIT {

    @Test
    void withoutProviderKeyStatusIsOffAndRunIs503() throws Exception {
        String sub = "sub-check-off-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of("document:read", "document:download"), Set.of()));

        MvcResult status = call(MockMvcRequestBuilders.get(DocumentCheckController.PATH + "/status"), bearer(sub));
        assertStatus(status, 200);
        assertThat(status.getResponse().getContentAsString()).isEqualTo("{\"enabled\":false}");
        assertStatus(call(MockMvcRequestBuilders.post(DocumentCheckController.PATH)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"documentId\":\"" + Ids.newUuidV7() + "\"}"), bearer(sub)), 503);
    }
}
