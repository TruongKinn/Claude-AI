package vn.xnk.trade.lc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import vn.xnk.trade.support.TradeIntegrationTest;

/** API thư tín dụng (thiết kế F6): tạo, sửa, chuyển trạng thái, lịch sử, phạm vi, phân trang. */
class LetterOfCreditIT extends TradeIntegrationTest {

    private static final String URL = API + "/letters-of-credit";

    private UUID branch;
    private UUID partner;
    private UUID contract;
    private String docs;

    @BeforeEach
    void fixtures() {
        branch = insertBranch();
        partner = insertPartner();
        contract = insertContract(partner, branch, "USD", "APPROVED", null);
        docs = register(internalContext("NV_CHUNG_TU", Set.of(branch), Set.of("USD"), Map.of()));
    }

    @Test
    void creatingTakesPartnerBranchAndCurrencyFromTheContractAndEncryptsTheAmount() throws Exception {
        JsonNode lc = created(body(Map.of("lcNo", " LC-01 ", "tolerancePercent", "5")));

        assertThat(lc.path("lcNo").asString()).isEqualTo("LC-01");
        assertThat(lc.path("status").asString()).isEqualTo("DRAFT");
        assertThat(lc.path("partnerId").asString()).isEqualTo(partner.toString());
        assertThat(lc.path("branchId").asString()).isEqualTo(branch.toString());
        assertThat(lc.path("currency").asString()).isEqualTo("USD");
        assertThat(lc.path("contractNo").asString()).startsWith("HD-T-");
        assertThat(lc.path("amount").asString()).isEqualTo("5000.0000");
        assertThat(lc.path("tolerancePercent").asString()).isEqualTo("5.00");
        assertThat(lc.path("presentationDays").asInt()).isEqualTo(21);
        assertThat(lc.path("presentationDeadline").isNull()).isTrue();
        assertThat(lc.path("nextDeadlineType").isNull()).as("bản nháp chưa có hạn phải theo dõi").isTrue();
        assertThat(jdbc.queryForObject("SELECT amount FROM letter_of_credit WHERE id = ?", String.class, id(lc)))
                .startsWith("enc:");
    }

    @Test
    void theFullLifeCycleIsRecordedInAnAppendOnlyHistory() throws Exception {
        JsonNode lc = created(body(Map.of()));
        UUID id = id(lc);
        JsonNode issued = ok(change(lc, "ISSUED", null), 200);
        assertThat(issued.path("nextDeadlineType").asString()).isEqualTo("LATEST_SHIPMENT");
        assertThat(issued.path("nextDeadline").asString()).isEqualTo(today().plusDays(30).toString());
        assertThat(issued.path("daysLeft").asInt()).isEqualTo(30);
        JsonNode presented = ok(change(issued, "PRESENTED", null), 200);
        JsonNode discrepant = ok(change(presented, "DISCREPANT", "Sai cảng dỡ"), 200);
        JsonNode again = ok(change(discrepant, "PRESENTED", null), 200);
        JsonNode accepted = ok(change(again, "ACCEPTED", null), 200);
        ok(change(accepted, "PAID", null), 200);

        JsonNode detail = ok(send(get(URL + "/" + id), docs, null, null), 200);
        List<String> steps = new ArrayList<>();
        detail.path("history").forEach(h -> steps.add(h.path("toStatus").asString()));
        assertThat(steps).containsExactly("DRAFT", "ISSUED", "PRESENTED", "DISCREPANT", "PRESENTED", "ACCEPTED",
                "PAID");
        assertThat(detail.path("history").get(3).path("note").asString()).isEqualTo("Sai cảng dỡ");
        assertThat(detail.path("history").get(0).path("actorId").asString()).isNotBlank();

        assertThatThrownBy(() -> jdbc.update("UPDATE lc_status_history SET note = 'x' WHERE lc_id = ?", id))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM lc_status_history WHERE lc_id = ?", id))
                .isInstanceOf(DataAccessException.class);
    }

    @Test
    void invalidTransitionsAndMissingNotesAreRefused() throws Exception {
        JsonNode lc = created(body(Map.of()));

        expectError(change(lc, "PAID", null), 409, "INVALID_STATE_TRANSITION", null);
        expectError(change(lc, "CANCELLED", " "), 422, "VALIDATION_ERROR", "note");
        assertThat(versionOf("letter_of_credit", id(lc))).isEqualTo(lc.path("version").asLong());
    }

    @Test
    void contentIsEditableInIssuedButNotAfterPresentation() throws Exception {
        JsonNode issued = ok(change(created(body(Map.of("lcNo", "LC-E"))), "ISSUED", null), 200);
        String url = URL + "/" + id(issued);

        JsonNode amended = ok(send(put(url), docs, issued.path("version").asLong(), body(Map.of("lcNo", "LC-E",
                "shippedDate", today().toString(), "presentationDays", 10))), 200);
        assertThat(amended.path("status").asString()).isEqualTo("ISSUED");
        assertThat(amended.path("presentationDeadline").asString()).isEqualTo(today().plusDays(10).toString());
        assertThat(amended.path("nextDeadlineType").asString()).isEqualTo("PRESENTATION");

        expectError(send(put(url), docs, issued.path("version").asLong(), body(Map.of("lcNo", "LC-E"))), 409,
                "VERSION_CONFLICT", null);
        expectError(send(put(url), docs, null, body(Map.of("lcNo", "LC-E"))), 428, "PRECONDITION_REQUIRED", null);
        UUID other = insertContract(partner, branch, "USD", "APPROVED", null);
        expectError(send(put(url), docs, amended.path("version").asLong(),
                body(Map.of("contractId", other.toString()))), 422, "VALIDATION_ERROR", "contractId");

        JsonNode presented = ok(change(amended, "PRESENTED", null), 200);
        expectError(send(put(url), docs, presented.path("version").asLong(), body(Map.of("lcNo", "LC-E"))), 409,
                "INVALID_STATE_TRANSITION", null);
    }

    @Test
    void theLcNumberIsUniquePerContract() throws Exception {
        created(body(Map.of("lcNo", "LC-DUP")));
        JsonNode second = created(body(Map.of("lcNo", "LC-OTHER")));

        expectError(send(post(URL), docs, null, body(Map.of("lcNo", "LC-DUP"))), 422, "VALIDATION_ERROR", "lcNo");
        expectError(send(put(URL + "/" + id(second)), docs, second.path("version").asLong(),
                body(Map.of("lcNo", "LC-DUP"))), 422, "VALIDATION_ERROR", "lcNo");
        UUID other = insertContract(partner, branch, "USD", "APPROVED", null);
        created(body(Map.of("lcNo", "LC-DUP", "contractId", other.toString())));
    }

    @Test
    void contentRulesAreReportedOnTheRightField() throws Exception {
        expectError(create(Map.of("latestShipmentDate", today().minusDays(1).toString())), 422,
                "VALIDATION_ERROR", "latestShipmentDate");
        expectError(create(Map.of("expiryDate", today().plusDays(29).toString())), 422, "VALIDATION_ERROR",
                "expiryDate");
        expectError(create(Map.of("amount", "0")), 422, "VALIDATION_ERROR", "amount");
        expectError(create(Map.of("presentationDays", 91)), 422, "VALIDATION_ERROR", "presentationDays");
        expectError(create(Map.of("shippedDate", today().plusDays(1).toString())), 422, "VALIDATION_ERROR",
                "shippedDate");
        JsonNode shippedToday = created(body(Map.of("shippedDate", today().toString())));
        expectError(send(put(URL + "/" + id(shippedToday)), docs, shippedToday.path("version").asLong(),
                body(Map.of("shippedDate", today().plusDays(1).toString()))), 422, "VALIDATION_ERROR", "shippedDate");
        expectError(create(Map.of("lcNo", " ")), 422, "VALIDATION_ERROR", "lcNo");

        UUID draft = insertContract(partner, branch, "USD", "DRAFT", null);
        expectError(create(Map.of("contractId", draft.toString())), 422, "VALIDATION_ERROR", "contractId");

        UUID otherContract = insertContract(partner, branch, "USD", "APPROVED", null);
        UUID foreignOrder = insertOrder(otherContract, partner, branch, "USD", "APPROVED", null);
        expectError(create(Map.of("orderId", foreignOrder.toString())), 422, "VALIDATION_ERROR", "orderId");
        UUID ownOrder = insertOrder(contract, partner, branch, "USD", "APPROVED", null);
        assertThat(created(body(Map.of("orderId", ownOrder.toString()))).path("orderId").asString())
                .isEqualTo(ownOrder.toString());
    }

    @Test
    void anotherBranchCannotSeeOrChangeTheLc() throws Exception {
        JsonNode lc = created(body(Map.of()));
        String other = register(internalContext("NV_CHUNG_TU", Set.of(insertBranch()), Set.of("USD"), Map.of()));
        String url = URL + "/" + id(lc);
        long version = lc.path("version").asLong();

        expectError(send(get(url), other, null, null), 404, "NOT_FOUND", null);
        expectError(send(put(url), other, version, body(Map.of())), 404, "NOT_FOUND", null);
        expectError(send(post(url + "/status"), other, version, json("toStatus", "ISSUED")), 404, "NOT_FOUND", null);
        expectError(send(post(URL), other, null, body(Map.of())), 404, "NOT_FOUND", null);
        assertThat(send(get(URL), other, null, null).getContentAsString()).doesNotContain(id(lc).toString());
        assertThat(versionOf("letter_of_credit", id(lc))).isEqualTo(version);
    }

    @Test
    void aSalesUserCanReadButNotManage() throws Exception {
        JsonNode lc = created(body(Map.of()));
        String sales = register(internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of()));

        ok(send(get(URL + "/" + id(lc)), sales, null, null), 200);
        expectError(send(post(URL), sales, null, body(Map.of())), 403, "ACCESS_DENIED", null);
    }

    @Test
    void lcsWithoutAnOpenDeadlineAreOrderedByExpiryAndTheCursorNeitherSkipsNorRepeats() throws Exception {
        String near = expiring(40);
        String farA = expiring(60);
        String farB = expiring(60);
        String farC = expiring(60);
        String last = expiring(90);

        List<String> seen = new ArrayList<>();
        String cursor = null;
        do {
            JsonNode page = ok(send(get(URL + "?limit=2&contractId=" + contract
                    + (cursor == null ? "" : "&cursor=" + cursor)), docs, null, null), 200);
            page.path("items").forEach(i -> {
                seen.add(i.path("id").asString());
                assertThat(i.has("history")).as("lịch sử chỉ có ở API chi tiết").isFalse();
            });
            cursor = page.path("nextCursor").isNull() || page.path("nextCursor").isMissingNode() ? null
                    : page.path("nextCursor").asString();
        } while (cursor != null);

        assertThat(seen).hasSize(5).startsWith(near).endsWith(last).doesNotHaveDuplicates().contains(farA, farB, farC);
        expectError(send(get(URL + "?cursor=khong-hop-le"), docs, null, null), 400, "BAD_REQUEST", null);
        JsonNode issued = ok(send(get(URL + "?status=ISSUED&contractId=" + contract), docs, null, null), 200);
        assertThat(issued.path("items")).isEmpty();
    }

    @Test
    void theNearestOpenDeadlineComesFirstAndClosedLcsComeLastAcrossPages() throws Exception {
        // L/C đã đóng hết hạn từ lâu không được chiếm trang đầu; hạn giao hàng còn 2 ngày phải đứng trước.
        String paid = listed("PAID", -20, -10, null);
        String cancelled = listed("CANCELLED", -20, -5, null);
        String draft = listed("DRAFT", 1, 1, null);
        String expiryOnly = listed("DISCREPANT", 1, 8, null);
        String presentation = listed("ISSUED", 1, 90, -16);
        String cappedByExpiry = listed("ISSUED", 1, 6, 0);
        String shipment = listed("ISSUED", 2, 120, null);
        String overdue = listed("ISSUED", -1, 100, null);

        List<String> seen = new ArrayList<>();
        List<String> deadlines = new ArrayList<>();
        List<Integer> pageSizes = new ArrayList<>();
        String cursor = null;
        do {
            JsonNode page = ok(send(get(URL + "?limit=4&contractId=" + contract
                    + (cursor == null ? "" : "&cursor=" + cursor)), docs, null, null), 200);
            pageSizes.add(page.path("items").size());
            page.path("items").forEach(i -> {
                seen.add(i.path("id").asString());
                if (!i.path("nextDeadline").isNull()) {
                    deadlines.add(i.path("nextDeadline").asString());
                }
            });
            cursor = page.path("nextCursor").isNull() ? null : page.path("nextCursor").asString();
        } while (cursor != null);

        assertThat(pageSizes).containsExactly(4, 4);
        assertThat(seen).containsExactly(overdue, shipment, presentation, cappedByExpiry, expiryOnly, draft, paid,
                cancelled);
        assertThat(deadlines).as("thứ tự SQL phải khớp nextDeadline tính bằng Java").hasSize(5).isSorted();
    }

    private String listed(String status, int latestShipment, int expiry, Integer shipped) {
        return insertLc(contract, null, status, today().plusDays(latestShipment), today().plusDays(expiry),
                shipped == null ? null : today().plusDays(shipped)).toString();
    }

    private String expiring(int days) throws Exception {
        return id(created(body(Map.of("expiryDate", today().plusDays(days).toString())))).toString();
    }

    /** Thân hợp lệ mặc định; {@code overrides} thay hoặc thêm trường. */
    private String body(Map<String, Object> overrides) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("lcNo", "LC-" + suffix());
        body.put("contractId", contract.toString());
        body.put("issuingBank", "Ngân hàng phát hành");
        body.put("amount", "5000");
        body.put("issueDate", today().toString());
        body.put("latestShipmentDate", today().plusDays(30).toString());
        body.put("expiryDate", today().plusDays(60).toString());
        body.putAll(overrides);
        return JSON.writeValueAsString(body);
    }

    private MockHttpServletResponse create(Map<String, Object> overrides) throws Exception {
        return send(post(URL), docs, null, body(overrides));
    }

    private JsonNode created(String body) throws Exception {
        return ok(send(post(URL), docs, null, body), 201);
    }

    private MockHttpServletResponse change(JsonNode lc, String to, String note) throws Exception {
        return send(post(URL + "/" + id(lc) + "/status"), docs, lc.path("version").asLong(),
                note == null ? json("toStatus", to) : json("toStatus", to, "note", note));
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

    private static UUID id(JsonNode lc) {
        return UUID.fromString(lc.path("id").asString());
    }

    private static JsonNode ok(MockHttpServletResponse r, int status) throws Exception {
        assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(status);
        return JSON.readTree(r.getContentAsString());
    }

    private static void expectError(MockHttpServletResponse r, int status, String code, String field)
            throws Exception {
        JsonNode problem = ok(r, status);
        assertThat(problem.path("code").asString()).isEqualTo(code);
        if (field != null) {
            assertThat(problem.path("errors").get(0).path("field").asString()).isEqualTo(field);
        }
    }
}
