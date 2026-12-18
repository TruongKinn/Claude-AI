package vn.xnk.master.partner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * Ẩn dữ liệu cá nhân của đối tác (FR-033): {@code partner_contact} và các trường cá nhân của {@code partner} bị
 * che, dòng đối tác và mọi tham chiếu tới nó (ví dụ tài khoản đối tác) vẫn còn. Không xóa cứng dòng nào.
 */
class PartnerAnonymizationIT extends MasterIntegrationTest {

    private static final String TAX_NO = "0312345678";
    private static final String BANK_ACCOUNT = "0011223344";
    private static final String ADDRESS = "12 Lê Lợi, Quận 1";

    private String code;
    private UUID partnerId;
    private TestUser manager;

    @BeforeEach
    void setUp() throws Exception {
        code = "ANON-" + suffix();
        manager = insertUserWithPermissions("partner:read", "partner:manage");
        addScope(manager, "CURRENCY", "USD");
        mvc.perform(post("/api/master/v1/partners")
                        .header("Authorization", "Bearer " + internalToken(manager.sub()))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\",\"name\":\"Đối tác cần ẩn\",\"country\":\"VN\","
                                + "\"type\":\"SUPPLIER\",\"address\":\"" + ADDRESS + "\",\"defaultCurrency\":\"USD\","
                                + "\"taxNo\":\"" + TAX_NO + "\",\"bankAccount\":\"" + BANK_ACCOUNT + "\","
                                + "\"contacts\":[{\"name\":\"Nguyễn Văn An\",\"email\":\"an@example.com\","
                                + "\"phone\":\"0901234567\"}]}"))
                .andExpect(status().isCreated());
        partnerId = jdbc.queryForObject("SELECT id FROM partner WHERE code = ?", UUID.class, code);
        addScope(manager, "PARTNER", partnerId.toString());
    }

    @Test
    void anonymizeBlanksPersonalFieldsOfThePartner() throws Exception {
        anonymize(partnerId).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("DONE"));

        Map<String, Object> row = jdbc.queryForMap(
                "SELECT tax_no_enc, bank_account_enc, address, status, anonymized_at FROM partner WHERE id = ?",
                partnerId);
        assertThat(row.get("tax_no_enc")).isNull();
        assertThat(row.get("bank_account_enc")).isNull();
        assertThat(row.get("address")).isNull();
        assertThat(row.get("status")).isEqualTo("ANONYMIZED");
        assertThat(row.get("anonymized_at")).isNotNull();
    }

    @Test
    void anonymizeBlanksContactDataWithoutDeletingTheContactRows() throws Exception {
        anonymize(partnerId).andExpect(status().isAccepted());

        Map<String, Object> contact = jdbc.queryForMap(
                "SELECT name, email, phone FROM partner_contact WHERE partner_id = ?", partnerId);
        assertThat(contact.get("name")).isEqualTo("ANONYMIZED");
        assertThat(contact.get("email")).isNull();
        assertThat(contact.get("phone")).isNull();
        assertThat(count("SELECT count(*) FROM partner_contact WHERE partner_id = ?", partnerId)).isEqualTo(1);
    }

    @Test
    void anonymizeKeepsThePartnerRowAndItsReferences() throws Exception {
        UUID accountId = UUID.randomUUID();
        jdbc.update("INSERT INTO user_account (id, keycloak_sub, realm, email, full_name, locale, status, partner_id) "
                + "VALUES (?, ?, 'PARTNER', ?, 'Tài khoản đối tác', 'en', 'ACTIVE', ?)",
                accountId, "sub-" + suffix(), "partner-" + suffix() + "@example.com", partnerId);

        anonymize(partnerId).andExpect(status().isAccepted());

        assertThat(count("SELECT count(*) FROM partner WHERE id = ? AND code = ?", partnerId, code)).isEqualTo(1);
        assertThat(count("SELECT count(*) FROM user_account WHERE id = ? AND partner_id = ?", accountId, partnerId))
                .isEqualTo(1);
    }

    @Test
    void anonymizeIsIdempotentForAnAlreadyAnonymizedPartner() throws Exception {
        anonymize(partnerId).andExpect(status().isAccepted());
        anonymize(partnerId).andExpect(status().isAccepted());

        assertThat(jdbc.queryForObject("SELECT status FROM partner WHERE id = ?", String.class, partnerId))
                .isEqualTo("ANONYMIZED");
    }

    @Test
    void partnerOutsideTheCallersScopeIsNotFound() throws Exception {
        UUID outside = insertPartner("OUT-" + suffix(), "USD");

        anonymize(outside).andExpect(status().isNotFound());

        assertThat(count("SELECT count(*) FROM partner WHERE id = ? AND status = 'ANONYMIZED'", outside)).isZero();
    }

    @Test
    void callerWithoutPartnerManageIsForbidden() throws Exception {
        TestUser reader = insertUserWithPermissions("partner:read");
        addScope(reader, "PARTNER", partnerId.toString());

        mvc.perform(post("/api/master/v1/partners/" + partnerId + "/anonymize")
                        .header("Authorization", "Bearer " + internalToken(reader.sub()))
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isForbidden());

        assertThat(jdbc.queryForObject("SELECT status FROM partner WHERE id = ?", String.class, partnerId))
                .isEqualTo("ACTIVE");
    }

    private ResultActions anonymize(UUID id) throws Exception {
        return mvc.perform(post("/api/master/v1/partners/" + id + "/anonymize")
                .header("Authorization", "Bearer " + internalToken(manager.sub()))
                .header("Idempotency-Key", UUID.randomUUID().toString()));
    }

    private long count(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0 : value;
    }
}
