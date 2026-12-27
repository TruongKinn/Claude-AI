package vn.xnk.trade.contract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import vn.xnk.trade.support.EventSchemas;
import vn.xnk.trade.support.TradeIntegrationTest;

/** Điều khoản thanh toán trên hợp đồng (thiết kế F1): lưu, trả về, sửa, lỗi, và chụp vào order.approved. */
class PaymentTermsIT extends TradeIntegrationTest {

    private static final List<Map<String, Object>> TERMS = List.of(
            Map.of("percent", "30", "trigger", "ORDER_DATE", "days", 0),
            Map.of("percent", "70.00", "trigger", "BL_DATE", "days", 60));

    private UUID branch;
    private UUID partner;
    private String clerk;
    private String director;

    @BeforeEach
    void fixtures() {
        branch = insertBranch();
        partner = insertPartner();
        clerk = register(internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of()));
        director = register(internalContext("GIAM_DOC_XNK", Set.of(branch), Set.of("USD"), Map.of()));
    }

    @Test
    void termsAreStoredInOrderAndReturnedByDetailAndList() throws Exception {
        JsonNode created = ok(send(post(API + "/contracts"), clerk, null, body("1000", TERMS)), 201);
        String id = created.path("id").asString();

        JsonNode detail = ok(send(get(API + "/contracts/" + id), clerk, null, null), 200);
        for (JsonNode view : List.of(created, detail)) {
            assertThat(view.path("paymentTerms")).hasSize(2);
            assertThat(view.path("paymentTerms").get(0).path("percent").asString()).isEqualTo("30.00");
            assertThat(view.path("paymentTerms").get(1).path("trigger").asString()).isEqualTo("BL_DATE");
            assertThat(view.path("paymentTerms").get(1).path("days").asInt()).isEqualTo(60);
        }
        JsonNode list = ok(send(get(API + "/contracts?partnerId=" + partner), clerk, null, null), 200);
        assertThat(list.path("items").get(0).path("paymentTerms")).hasSize(2);
    }

    @Test
    void createWithoutTermsMeansEmptyAndUpdateReplacesWhatWasThere() throws Exception {
        JsonNode created = ok(send(post(API + "/contracts"), clerk, null, body("1000", null)), 201);
        assertThat(created.path("paymentTerms").isArray()).isTrue();
        assertThat(created.path("paymentTerms")).isEmpty();
        String url = API + "/contracts/" + created.path("id").asString();

        JsonNode withTerms = ok(send(patch(url), clerk, created.path("version").asLong(), body("1000", TERMS)), 200);
        assertThat(withTerms.path("paymentTerms")).hasSize(2);
        assertThat(withTerms.path("version").asLong()).as("đổi điều khoản phải đổi ETag")
                .isGreaterThan(created.path("version").asLong());

        JsonNode single = ok(send(patch(url), clerk, withTerms.path("version").asLong(), body("1000",
                List.of(Map.of("percent", "100", "trigger", "ARRIVAL_DATE", "days", 15)))), 200);
        assertThat(single.path("paymentTerms")).hasSize(1);
        assertThat(single.path("paymentTerms").get(0).path("trigger").asString()).isEqualTo("ARRIVAL_DATE");

        JsonNode cleared = ok(send(patch(url), clerk, single.path("version").asLong(), body("1000", null)), 200);
        assertThat(cleared.path("paymentTerms")).isEmpty();
    }

    @Test
    void invalidTermsAreReportedOnThePaymentTermsField() throws Exception {
        var response = send(post(API + "/contracts"), clerk, null, body("1000",
                List.of(Map.of("percent", "99.99", "trigger", "BL_DATE", "days", 1))));

        assertThat(response.getStatus()).isEqualTo(422);
        JsonNode problem = JSON.readTree(response.getContentAsString());
        assertThat(problem.path("code").asString()).isEqualTo("VALIDATION_ERROR");
        assertThat(problem.path("errors").get(0).path("field").asString()).isEqualTo("paymentTerms");
    }

    @Test
    void anApprovedContractCannotChangeOnlyItsTerms() throws Exception {
        UUID id = insertContract(partner, branch, "USD", "APPROVED", null);

        var response = send(patch(API + "/contracts/" + id), clerk, versionOf("contract", id), body("1000", TERMS));

        assertThat(response.getStatus()).isEqualTo(409);
        assertThat(count("SELECT count(*) FROM contract_payment_term WHERE contract_id = ?", id)).isZero();
    }

    @Test
    void manualApprovalPublishesTheTermsInOrder() throws Exception {
        UUID product = insertProduct();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        insertPaymentTerm(contract, 0, "30.00", "ORDER_DATE", 0);
        insertPaymentTerm(contract, 1, "70.00", "BL_DATE", 60);

        JsonNode payload = approveOrderOf(contract, product);

        assertThat(payload.path("paymentTerms")).hasSize(2);
        assertThat(payload.path("paymentTerms").get(0).path("trigger").asString()).isEqualTo("ORDER_DATE");
        assertThat(payload.path("paymentTerms").get(1).path("percent").asString()).isEqualTo("70.00");
        assertThat(payload.path("paymentTerms").get(1).path("days").isInt()).isTrue();
    }

    @Test
    void aContractWithoutTermsPublishesAnEmptyList() throws Exception {
        JsonNode payload = approveOrderOf(insertContract(partner, branch, "USD", "APPROVED", null), insertProduct());

        assertThat(payload.path("paymentTerms").isArray()).isTrue();
        assertThat(payload.path("paymentTerms")).isEmpty();
    }

    private JsonNode approveOrderOf(UUID contract, UUID product) throws Exception {
        String id = ok(send(post(API + "/orders"), clerk, null, orderBody(contract, product)), 201)
                .path("id").asString();
        UUID order = UUID.fromString(id);
        ok(send(post(API + "/orders/" + id + "/submit"), clerk, versionOf("trade_order", order), null), 200);
        ok(send(post(API + "/orders/" + id + "/approve"), director, versionOf("trade_order", order), null), 200);
        String envelope = outboxEvent("order.approved", order);
        assertThat(EventSchemas.errors("order.approved", envelope)).isEmpty();
        return JSON.readTree(envelope).path("payload");
    }

    private String body(String value, List<Map<String, Object>> terms) {
        Object[] base = {"partnerId", partner.toString(), "branchId", branch.toString(), "direction", "IMPORT",
                "incoterm", "FOB", "currency", "USD", "totalValue", value, "signedDate", today().toString()};
        if (terms == null) {
            return json(base);
        }
        Object[] all = java.util.Arrays.copyOf(base, base.length + 2);
        all[base.length] = "paymentTerms";
        all[base.length + 1] = terms;
        return json(all);
    }

    private MockHttpServletResponse send(MockHttpServletRequestBuilder req, String token, Long version, String body)
            throws Exception {
        req.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .header("Idempotency-Key", UUID.randomUUID().toString());
        if (version != null) {
            req.header("If-Match", etag(version));
        }
        if (body != null) {
            req.content(body);
        }
        return mvc.perform(req).andReturn().getResponse();
    }

    private static JsonNode ok(MockHttpServletResponse response, int status) throws Exception {
        assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(status);
        return JSON.readTree(response.getContentAsString());
    }
}
