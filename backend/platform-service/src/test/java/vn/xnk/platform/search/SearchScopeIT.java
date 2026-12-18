package vn.xnk.platform.search;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * T188 (FR-026, R16): kết quả tìm kiếm luôn nằm trong phạm vi của người gọi; đối tác chỉ thấy của mình.
 * Dữ liệu đi qua Kafka thật, chỉ mục OpenSearch thật, và truy vấn đi qua {@code GET /search}.
 */
class SearchScopeIT extends AbstractPlatformIT {

    private static final String TRADE_TOPIC = "xnk.trade.v1";
    private static final String MASTER_TOPIC = "xnk.master.v1";
    private static final String PATH = "/api/platform/v1/search";

    @Test
    void resultsStayInsideCallerScopeAndPartnerSeesOnlyOwnRecords() throws Exception {
        String token = "scope" + Long.toHexString(System.nanoTime());
        UUID branchA = Ids.newUuidV7();
        UUID branchB = Ids.newUuidV7();
        UUID partnerOne = Ids.newUuidV7();
        UUID partnerTwo = Ids.newUuidV7();
        UUID orderA = Ids.newUuidV7();
        UUID orderB = Ids.newUuidV7();

        publish(MASTER_TOPIC, envelope(Ids.newUuidV7(), "partner.changed", "Partner", partnerOne,
                EventEnvelope.Actor.system("master-sync"),
                payload("partnerId", partnerOne.toString(), "code", "P1", "name", token + " doi tac mot",
                        "status", "ACTIVE")));
        publish(MASTER_TOPIC, envelope(Ids.newUuidV7(), "partner.changed", "Partner", partnerTwo,
                EventEnvelope.Actor.system("master-sync"),
                payload("partnerId", partnerTwo.toString(), "code", "P2", "name", token + " doi tac hai",
                        "status", "ACTIVE")));
        publish(TRADE_TOPIC, envelope(Ids.newUuidV7(), "order.created", "Order", orderA,
                EventEnvelope.Actor.user(Ids.newUuidV7(), branchA, partnerOne),
                payload("orderId", orderA.toString(), "no", "DH-A-" + token, "contractId", Ids.newUuidV7().toString(),
                        "partnerId", partnerOne.toString(), "branchId", branchA.toString(), "currency", "USD",
                        "direction", "EXPORT", "totalAmount", "100.0000")));
        publish(TRADE_TOPIC, envelope(Ids.newUuidV7(), "order.created", "Order", orderB,
                EventEnvelope.Actor.user(Ids.newUuidV7(), branchB, partnerTwo),
                payload("orderId", orderB.toString(), "no", "DH-B-" + token, "contractId", Ids.newUuidV7().toString(),
                        "partnerId", partnerTwo.toString(), "branchId", branchB.toString(), "currency", "VND",
                        "direction", "EXPORT", "totalAmount", "200.0000")));

        String internalA = "sub-search-a-" + token;
        String internalB = "sub-search-b-" + token;
        String partnerOneSub = "sub-search-p1-" + token;
        String noBranchSub = "sub-search-none-" + token;
        String usdOnlySub = "sub-search-usd-" + token;
        Set<String> searchAndRead = Set.of("order:read", "document:read", "report:view");
        grant(internalA, internalUser(Ids.newUuidV7(), internalA, searchAndRead, Set.of(branchA)));
        grant(internalB, internalUser(Ids.newUuidV7(), internalB, searchAndRead, Set.of(branchB)));
        grant(partnerOneSub, partnerUser(Ids.newUuidV7(), partnerOneSub, searchAndRead, partnerOne));
        grant(noBranchSub, internalUser(Ids.newUuidV7(), noBranchSub, searchAndRead, Set.of()));
        AccessContext usd = new AccessContext(Ids.newUuidV7(), usdOnlySub, vn.xnk.common.security.Realm.INTERNAL,
                searchAndRead, Set.of(branchA), Set.of(), Set.of("USD"), java.util.Map.of());
        grant(usdOnlySub, usd);

        await("chỉ mục có đủ hai đơn hàng", Duration.ofSeconds(90), () -> {
            try {
                return search(internalA, token, "order").contains(orderA.toString())
                        && search(internalB, token, "order").contains(orderB.toString());
            } catch (Exception ex) {
                return false;
            }
        });

        // Nội bộ chi nhánh A: chỉ thấy đơn của A.
        List<String> aOrders = search(internalA, token, "order");
        assertThat(aOrders).containsExactly(orderA.toString());

        // Nội bộ chi nhánh B: chỉ thấy đơn của B.
        assertThat(search(internalB, token, "order")).containsExactly(orderB.toString());

        // Đối tác P1: chỉ đơn và đối tác của P1, không thấy đơn hay đối tác của P2.
        List<String> partnerHits = search(partnerOneSub, token, "order,partner");
        assertThat(partnerHits).containsExactlyInAnyOrder(orderA.toString(), partnerOne.toString());
        assertThat(partnerHits).doesNotContain(orderB.toString(), partnerTwo.toString());

        // Người nội bộ không có chi nhánh: mặc định từ chối, không thấy gì.
        assertThat(search(noBranchSub, token, "order,partner")).isEmpty();

        // Phạm vi đồng tiền: người chỉ có USD không thấy đơn VND.
        assertThat(search(usdOnlySub, token, "order")).containsExactly(orderA.toString());
    }

    @Test
    void anonymousAndShortQueriesAreRejected() throws Exception {
        MvcResult anonymous = call(MockMvcRequestBuilders.get(PATH).param("q", "abc"), null);
        assertThat(anonymous.getResponse().getStatus()).isEqualTo(401);

        String sub = "sub-search-short-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of("report:view"), Set.of(Ids.newUuidV7())));
        MvcResult tooShort = call(MockMvcRequestBuilders.get(PATH).param("q", "a"), bearer(sub));
        assertThat(tooShort.getResponse().getStatus()).isEqualTo(400);
    }

    /** Gọi {@code GET /search} và trả danh sách id của các kết quả. */
    private List<String> search(String sub, String query, String types) throws Exception {
        String authorization = sub.startsWith("sub-search-p1-") ? partnerBearer(sub) : bearer(sub);
        MvcResult result = call(MockMvcRequestBuilders.get(PATH).param("q", query).param("types", types)
                .param("limit", "100"), authorization);
        assertStatus(result, 200);
        JsonNode items = JSON.readTree(result.getResponse().getContentAsString()).path("items");
        List<String> ids = new ArrayList<>();
        items.forEach(item -> ids.add(item.path("id").asString()));
        return ids;
    }
}
