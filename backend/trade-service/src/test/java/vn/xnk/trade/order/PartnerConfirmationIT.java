package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.trade.support.EventSchemas;
import vn.xnk.trade.support.TradeIntegrationTest;

/** Đối tác xác nhận đơn hoặc yêu cầu sửa trên cổng (thiết kế F4). */
class PartnerConfirmationIT extends TradeIntegrationTest {

    private static final String EVENT = "order.partner_responded";

    private UUID partner;
    private UUID branch;
    private String token;

    @BeforeEach
    void fixtures() {
        partner = insertPartner();
        branch = insertBranch();
        token = registerPartner(partner);
    }

    @Test
    void confirmingStoresTheAnswerAndPublishesASchemaValidEvent() throws Exception {
        UUID order = order("APPROVED");

        JsonNode view = JSON.readTree(expect(answer(token, order, "CONFIRMED", null), 200).getContentAsString());

        assertThat(view.path("partnerConfirmation").asString()).isEqualTo("CONFIRMED");
        assertThat(view.path("partnerNote").isNull() || view.path("partnerNote").isMissingNode()).isTrue();
        assertThat(view.path("partnerRespondedAt").asString()).isNotBlank();
        assertThat(view.path("version").asLong()).isEqualTo(versionOf("trade_order", order));

        String envelope = outboxEvent(EVENT, order);
        assertThat(EventSchemas.errors(EVENT, envelope)).isEmpty();
        JsonNode payload = JSON.readTree(envelope).path("payload");
        assertThat(payload.path("decision").asString()).isEqualTo("CONFIRMED");
        assertThat(payload.path("note").asString()).isEmpty();
        assertThat(payload.path("branchId").asString()).isEqualTo(branch.toString());
    }

    @Test
    void aChangeRequestCanBeFollowedByAConfirmationWhichIsFinal() throws Exception {
        UUID order = order("IN_FULFILLMENT");

        expect(answer(token, order, "CHANGE_REQUESTED", "  Sai đơn giá dòng 2 "), 200);
        assertThat(jdbc.queryForObject("SELECT partner_note FROM trade_order WHERE id = ?", String.class, order))
                .isEqualTo("Sai đơn giá dòng 2");
        expect(answer(token, order, "CONFIRMED", null), 200);

        expectCode(answer(token, order, "CHANGE_REQUESTED", "Đổi ý"), 409, "INVALID_STATE_TRANSITION");
        assertThat(confirmation(order)).isEqualTo("CONFIRMED");
        assertThat(count("SELECT count(*) FROM outbox_event WHERE event_type = ? AND key = ?", EVENT,
                order.toString())).isEqualTo(2);
    }

    @Test
    void aChangeRequestWithoutANoteIsRejected() throws Exception {
        UUID order = order("APPROVED");

        var response = answer(token, order, "CHANGE_REQUESTED", "   ");

        expectCode(response, 422, "VALIDATION_ERROR");
        assertThat(JSON.readTree(response.getContentAsString()).path("errors").get(0).path("field").asString())
                .isEqualTo("note");
        assertThat(confirmation(order)).isEqualTo("PENDING");
    }

    @Test
    void aDraftOrderCannotBeConfirmed() throws Exception {
        UUID order = order("DRAFT");

        expectCode(answer(token, order, "CONFIRMED", null), 409, "INVALID_STATE_TRANSITION");
        assertThat(confirmation(order)).isEqualTo("PENDING");
    }

    @Test
    void anotherPartnersOrderIsNotFoundAndStaysUnchanged() throws Exception {
        UUID order = order("APPROVED");
        String other = registerPartner(insertPartner());

        expectCode(answer(other, order, "CONFIRMED", null), 404, "NOT_FOUND");

        assertThat(confirmation(order)).isEqualTo("PENDING");
        assertThat(count("SELECT count(*) FROM outbox_event WHERE event_type = ? AND key = ?", EVENT,
                order.toString())).isZero();
    }

    @Test
    void anInternalUserIsRefusedEvenWithThePermission() throws Exception {
        UUID order = order("APPROVED");
        String internal = register(new AccessContext(UUID.randomUUID(), "sub-" + UUID.randomUUID(), Realm.INTERNAL,
                Set.of("order:confirm"), Set.of(branch), Set.of(), Set.of(), Map.of()));

        expectCode(answer(internal, order, "CONFIRMED", null), 403, "ACCESS_DENIED");
        assertThat(confirmation(order)).isEqualTo("PENDING");
    }

    @Test
    void theIdempotencyKeyIsRequired() throws Exception {
        var response = mvc.perform(post(API + "/orders/" + order("APPROVED") + "/partner-confirmation")
                .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content(json("decision", "CONFIRMED"))).andReturn().getResponse();

        expectCode(response, 400, "IDEMPOTENCY_KEY_REQUIRED");
    }

    @Test
    void onlyOneOfTwoSimultaneousConfirmationsWins() throws Exception {
        UUID order = order("APPROVED");
        CyclicBarrier start = new CyclicBarrier(2);
        Callable<Integer> confirm = () -> {
            start.await();
            return answer(token, order, "CONFIRMED", null).getStatus();
        };
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Integer> statuses = new java.util.ArrayList<>();
            for (var result : pool.invokeAll(List.of(confirm, confirm))) {
                statuses.add(result.get());
            }
            assertThat(statuses).containsExactlyInAnyOrder(200, 409);
        }
        assertThat(count("SELECT count(*) FROM outbox_event WHERE event_type = ? AND key = ?", EVENT,
                order.toString())).isEqualTo(1);
    }

    private UUID order(String status) {
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        return insertOrder(contract, partner, branch, "USD", status, null);
    }

    private String confirmation(UUID order) {
        return jdbc.queryForObject("SELECT partner_confirmation FROM trade_order WHERE id = ?", String.class, order);
    }

    private MockHttpServletResponse answer(String bearer, UUID order, String decision, String note)
            throws Exception {
        return mvc.perform(post(API + "/orders/" + order + "/partner-confirmation")
                .header("Authorization", "Bearer " + bearer)
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content(note == null ? json("decision", decision) : json("decision", decision, "note", note)))
                .andReturn().getResponse();
    }

    private static MockHttpServletResponse expect(MockHttpServletResponse r, int status) throws Exception {
        assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(status);
        return r;
    }

    private static void expectCode(MockHttpServletResponse r, int status, String code) throws Exception {
        assertThat(JSON.readTree(expect(r, status).getContentAsString()).path("code").asString()).isEqualTo(code);
    }
}
