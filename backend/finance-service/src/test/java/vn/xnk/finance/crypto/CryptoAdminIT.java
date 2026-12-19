package vn.xnk.finance.crypto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** API quản trị mã hóa: cần user:manage, không trả vật liệu khóa, thử mã hóa/giải mã khớp nhau. */
class CryptoAdminIT extends FinanceIntegrationTest {

    private static final String BASE = API + "/admin/crypto";
    private static final PermissionMatrix MATRIX = PermissionMatrix.load();
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void adminSeesKeysWithoutKeyMaterialAndFieldProgress() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("QUAN_TRI"), UUID.randomUUID()));

        String keys = mvc.perform(get(BASE + "/keys").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(keys).doesNotContain("raw:").doesNotContain("kek:");
        assertThat(JSON.readTree(keys).isArray()).isTrue();
        boolean hasActive = false;
        for (JsonNode key : JSON.readTree(keys)) {
            hasActive |= "ACTIVE".equals(key.path("status").asString());
        }
        assertThat(hasActive).isTrue();

        String fields = mvc.perform(get(BASE + "/fields").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(fields).contains("account_item").contains("outstanding_amount");
    }

    @Test
    void userWithoutUserManageIsForbidden() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("KE_TOAN"), UUID.randomUUID()));

        mvc.perform(get(BASE + "/keys").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE + "/keys/rotate").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void testEncryptThenDecryptRoundTripsAndRejectsTampering() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("QUAN_TRI"), UUID.randomUUID()));

        String encrypted = mvc.perform(post(BASE + "/test/encrypt")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"plain\":\"1234.5678\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode body = JSON.readTree(encrypted);
        String cipher = body.path("cipher").asString();
        assertThat(cipher).startsWith("enc:v1:");

        String decrypted = mvc.perform(post(BASE + "/test/decrypt")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cipher\":\"" + cipher + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JSON.readTree(decrypted).path("plain").asString()).isEqualTo("1234.5678");

        String tampered = cipher.substring(0, cipher.length() - 2) + (cipher.endsWith("AA") ? "BB" : "AA");
        mvc.perform(post(BASE + "/test/decrypt")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cipher\":\"" + tampered + "\"}"))
                .andExpect(status().isUnprocessableEntity());
    }
}
