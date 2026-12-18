package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import vn.xnk.trade.support.TradeIntegrationTest;

/** Idempotency-Key (api-conventions mục 5): gửi trùng khóa chỉ tạo một đơn; khác nội dung bị từ chối. */
class OrderIdempotencyIT extends TradeIntegrationTest {

    @Test
    void repeatedKeyWithSameBodyCreatesOnlyOneOrder() throws Exception {
        UUID branch = insertBranch();
        UUID partner = insertPartner();
        UUID product = insertProduct();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        String token = register(internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of()));
        String key = UUID.randomUUID().toString();
        String body = orderBody(contract, product);

        MvcResult first = create(token, key, body);
        MvcResult second = create(token, key, body);

        assertThat(first.getResponse().getStatus()).isEqualTo(201);
        assertThat(second.getResponse().getStatus()).isEqualTo(201);
        assertThat(second.getResponse().getHeader("Idempotency-Replayed")).isEqualTo("true");
        assertThat(idOf(second)).isEqualTo(idOf(first));
        assertThat(count("SELECT count(*) FROM trade_order WHERE contract_id = ?", contract)).isEqualTo(1);
    }

    @Test
    void sameKeyWithDifferentBodyIsRejected() throws Exception {
        UUID branch = insertBranch();
        UUID partner = insertPartner();
        UUID product = insertProduct();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        String token = register(internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of()));
        String key = UUID.randomUUID().toString();

        create(token, key, orderBody(contract, product));
        MvcResult changed = create(token, key, orderBody(contract, product).replace("\"2\"", "\"3\""));

        assertThat(changed.getResponse().getStatus()).isEqualTo(422);
        assertThat(JSON.readTree(changed.getResponse().getContentAsString()).path("code").asString())
                .isEqualTo("IDEMPOTENCY_KEY_REUSED");
    }

    @Test
    void createWithoutKeyIsRejected() throws Exception {
        UUID branch = insertBranch();
        UUID partner = insertPartner();
        UUID product = insertProduct();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        String token = register(internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of()));

        MvcResult result = mvc.perform(post(API + "/orders")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(orderBody(contract, product)))
                .andReturn();

        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(JSON.readTree(result.getResponse().getContentAsString()).path("code").asString())
                .isEqualTo("IDEMPOTENCY_KEY_REQUIRED");
    }

    private MvcResult create(String token, String key, String body) throws Exception {
        return mvc.perform(post(API + "/orders")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", key)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andReturn();
    }

    private String idOf(MvcResult result) throws Exception {
        return JSON.readTree(result.getResponse().getContentAsString()).path("id").asString();
    }
}
