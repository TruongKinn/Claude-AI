package vn.xnk.master.partner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * Giá trị bí mật của đối tác (FR-032) khi sửa: taxNo hoặc bankAccount vắng mặt, hoặc gửi lại đúng dạng che
 * ({@code ****1234}), nghĩa là không đổi và không ghi đè giá trị đã lưu. Gửi giá trị mới thì ghi.
 */
class PartnerSecretMaskingIT extends MasterIntegrationTest {

    private static final String TAX_NO = "0312345678";
    private static final String BANK_ACCOUNT = "0011223344";

    private String code;
    private UUID partnerId;
    private TestUser manager;

    @BeforeEach
    void setUp() throws Exception {
        String s = suffix();
        code = "MASK-" + s;
        manager = insertUserWithPermissions("partner:read", "partner:manage");
        addScope(manager, "CURRENCY", "USD");
        // Đăng ký đối tác qua API để giá trị bí mật được mã hóa đúng cách như khi sử dụng thực tế.
        mvc.perform(post("/api/master/v1/partners")
                        .header("Authorization", "Bearer " + internalToken(manager.sub()))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\",\"name\":\"Đối tác che\",\"country\":\"VN\","
                                + "\"type\":\"SUPPLIER\",\"defaultCurrency\":\"USD\",\"taxNo\":\"" + TAX_NO
                                + "\",\"bankAccount\":\"" + BANK_ACCOUNT + "\"}"))
                .andExpect(status().isCreated());
        partnerId = jdbc.queryForObject("SELECT id FROM partner WHERE code = ?", UUID.class, code);
        addScope(manager, "PARTNER", partnerId.toString());
    }

    @Test
    void absentSecretsKeepTheStoredValues() throws Exception {
        patchPartner("{\"code\":\"" + code + "\",\"name\":\"Đổi tên\",\"country\":\"VN\",\"type\":\"SUPPLIER\","
                + "\"defaultCurrency\":\"USD\"}");

        assertStoredSecrets(TAX_NO, BANK_ACCOUNT);
    }

    @Test
    void maskedSecretsEchoedBackKeepTheStoredValues() throws Exception {
        patchPartner("{\"code\":\"" + code + "\",\"name\":\"Đổi tên\",\"country\":\"VN\",\"type\":\"SUPPLIER\","
                + "\"defaultCurrency\":\"USD\",\"taxNo\":\"****5678\",\"bankAccount\":\"****3344\"}");

        assertStoredSecrets(TAX_NO, BANK_ACCOUNT);
    }

    @Test
    void newSecretValuesAreWritten() throws Exception {
        patchPartner("{\"code\":\"" + code + "\",\"name\":\"Đổi tên\",\"country\":\"VN\",\"type\":\"SUPPLIER\","
                + "\"defaultCurrency\":\"USD\",\"taxNo\":\"0999888777\"}");

        assertStoredSecrets("0999888777", BANK_ACCOUNT);
    }

    private void patchPartner(String body) throws Exception {
        long version = versionOf("partner", partnerId);
        mvc.perform(patch("/api/master/v1/partners/" + partnerId)
                        .header("Authorization", "Bearer " + internalToken(manager.sub()))
                        .header("If-Match", "\"" + version + "\"")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());
    }

    /** Người có partner:manage đọc giá trị đầy đủ, nên so trực tiếp với giá trị đã lưu. */
    private void assertStoredSecrets(String expectedTaxNo, String expectedBankAccount) throws Exception {
        mvc.perform(get("/api/master/v1/partners/" + partnerId)
                        .header("Authorization", "Bearer " + internalToken(manager.sub())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.taxNo").value(expectedTaxNo))
                .andExpect(jsonPath("$.bankAccount").value(expectedBankAccount));
    }
}
