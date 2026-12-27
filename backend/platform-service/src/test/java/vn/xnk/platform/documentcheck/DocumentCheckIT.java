package vn.xnk.platform.documentcheck;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * /document-checks đầu cuối: logistics, trade, master, kho tệp và Claude đều do {@link FakeHttp} đóng vai; cơ sở dữ
 * liệu, Redis (giới hạn tần suất) và outbox là thật.
 */
class DocumentCheckIT extends AbstractPlatformIT {

    private static final FakeHttp HTTP = new FakeHttp();
    private static final String PATH = DocumentCheckController.PATH;
    private static final String CLAUDE = "/v1/messages";

    private final UUID document = Ids.newUuidV7();
    private final UUID order = Ids.newUuidV7();
    private final UUID branch = Ids.newUuidV7();
    private final UUID partner = Ids.newUuidV7();
    private String user;

    @DynamicPropertySource
    static void fakes(DynamicPropertyRegistry registry) {
        registry.add("xnk.document-check.enabled", () -> "true");
        for (String name : new String[] {"master-base-url", "trade-base-url", "logistics-base-url", "base-url",
                "gemini-base-url"}) {
            registry.add("xnk.assistant." + name, HTTP::url);
        }
        registry.add("xnk.assistant.api-key", () -> "test-key");
        registry.add("xnk.assistant.model", () -> "claude-test");
        registry.add("xnk.assistant.gemini-api-key", () -> "");
        registry.add("xnk.assistant.default-provider", () -> "claude");
    }

    @BeforeEach
    void happyWorld() {
        HTTP.reset();
        user = newUser("document:read", "document:download", "order:read");
        document(document, "COMMERCIAL_INVOICE", 2, file("OLD", 1, "CLEAN") + "," + file("F0", 2, "CLEAN") + ","
                + file("F1", 2, "CLEAN"));
        HTTP.reply("/api/trade/v1/orders/" + order, 200, """
                {"id":"%s","currency":"USD","totalAmount":"1250.0000","lines":[{"productSku":"CF-01",
                 "quantity":"100.0000","unitPrice":"12.5000","lineTotal":"1250.0000"}]}""".formatted(order));
        HTTP.reply("/tep", 200, "%PDF-1.7 nội dung");
        claude("USD", "1,250.00", "CF-01", null, "100");
    }

    private String newUser(String... permissions) {
        String sub = "sub-check-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of(permissions), Set.of(branch)));
        return bearer(sub);
    }

    private static UUID fileId(String name) {
        return UUID.nameUUIDFromBytes(name.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    private static String file(String name, int version, String scan) {
        return "{\"id\":\"%s\",\"version\":%d,\"sizeBytes\":10,\"scanStatus\":\"%s\"}".formatted(fileId(name),
                version, scan);
    }

    private void document(UUID id, String type, int version, String files) {
        HTTP.reply("/api/logistics/v1/documents/" + id, 200, """
                {"id":"%s","type":"%s","orderId":"%s","branchId":"%s","partnerId":"%s","currentVersion":%d,
                 "files":[%s]}""".formatted(id, type, order, branch, partner, version, files));
        HTTP.reply("/api/logistics/v1/documents/" + id + "/files/" + fileId("F1") + "/download-url", 200,
                "{\"url\":\"" + HTTP.url() + "/tep?X-Sig=bimat\",\"expiresAt\":\"2027-01-01T00:00:00Z\"}");
    }

    private void claude(String currency, String total, String sku, String description, String quantity) {
        var line = JSON.createObjectNode().put("description", description).put("sku", sku).put("quantity", quantity)
                .put("unitPrice", "12.50").put("lineTotal", "1,250.00");
        var root = JSON.createObjectNode().put("number", "INV-7").put("currency", currency).put("total", total);
        root.putArray("lines").add(line);
        claudeText(root.toString());
    }

    private void claudeText(String text) {
        var reply = JSON.createObjectNode().put("stop_reason", "end_turn");
        reply.putArray("content").addObject().put("type", "text").put("text", text);
        HTTP.reply(CLAUDE, 200, reply.toString());
    }

    private MvcResult run(String body, String authorization) throws Exception {
        return call(MockMvcRequestBuilders.post(PATH).contentType(MediaType.APPLICATION_JSON).content(body),
                authorization);
    }

    private MvcResult run(UUID id) throws Exception {
        return run("{\"documentId\":\"" + id + "\"}", user);
    }

    private MvcResult list(String authorization) throws Exception {
        return call(MockMvcRequestBuilders.get(PATH).param("documentId", document.toString()), authorization);
    }

    private static JsonNode body(MvcResult result) throws Exception {
        return JSON.readTree(result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
    }

    private void assertNothingSentOut() {
        assertThat(HTTP.requests(CLAUDE)).isEmpty();
    }

    @Test
    void matchingInvoiceIsStoredEncryptedAuditedAndListed() throws Exception {
        MvcResult created = run(document);

        assertStatus(created, 201);
        JsonNode check = body(created);
        assertThat(check.path("result").asString()).isEqualTo("MATCHED");
        assertThat(check.path("documentVersion").asInt()).isEqualTo(2);
        assertThat(check.path("provider").asString()).isEqualTo("claude");
        assertThat(check.path("model").asString()).isEqualTo("claude-test");
        assertThat(check.path("extractedNumber").asString()).isEqualTo("INV-7");
        assertThat(check.path("extractedTotal").asString()).isEqualTo("1,250.00");
        assertThat(check.path("lines")).hasSize(1);
        assertThat(check.path("findings")).isEmpty();

        // JWT của người gọi đi tới từng service, không đi tới kho tệp hay nhà cung cấp AI.
        assertThat(HTTP.received).allSatisfy(r -> assertThat(r.headers().getFirst("Authorization"))
                .isEqualTo(r.path().startsWith("/api/") ? user : null));
        // Chỉ đọc: không gọi API ghi nào nên không thể đổi trạng thái chứng từ.
        assertThat(HTTP.received).filteredOn(r -> !r.path().equals(CLAUDE)).allMatch(r -> r.method().equals("GET"));

        String id = check.path("id").asString();
        assertThat(jdbc.queryForObject("SELECT payload_enc FROM platform.document_check WHERE id = ?::uuid",
                String.class, id)).doesNotContain("INV-7").doesNotContain("CF-01").doesNotContain("1,250");
        String audit = jdbc.queryForObject("""
                SELECT payload::text FROM outbox_event WHERE topic = 'xnk.audit.v1' AND payload::text LIKE ?
                """, String.class, "%" + document + "%");
        assertThat(audit).contains("document.check").contains("MATCHED").doesNotContain("INV-7")
                .doesNotContain("1,250").doesNotContain("bimat");

        MvcResult listed = list(user);
        assertStatus(listed, 200);
        assertThat(body(listed)).hasSize(1);
        assertThat(body(listed).path(0)).isEqualTo(check);
    }

    @Test
    void mismatchesAndCrossDocumentCheck() throws Exception {
        claude("EUR", "1,250.00", "CF-01", null, "90");
        JsonNode invoice = body(run(document));
        assertThat(invoice.path("result").asString()).isEqualTo("MISMATCHED");
        assertThat(invoice.path("findings").findValuesAsString("code")).containsExactly("CURRENCY", "QUANTITY");

        UUID packing = Ids.newUuidV7();
        document(packing, "PACKING_LIST", 1, file("F1", 1, "CLEAN"));
        claude(null, null, "CF-01", null, "100");
        JsonNode second = body(run(packing));
        assertThat(second.path("findings").findValuesAsString("code")).containsExactly("CROSS_DOCUMENT_QUANTITY");
        assertThat(second.path("result").asString()).isEqualTo("MISMATCHED");
    }

    @Test
    void newestFilePendingOrInfectedIsRefusedInsteadOfReadingAnOlderCleanOne() throws Exception {
        document(document, "COMMERCIAL_INVOICE", 2, file("F1", 2, "CLEAN") + "," + file("F2", 2, "PENDING"));
        MvcResult pending = run(document);
        assertStatus(pending, 422);
        assertThat(body(pending).path("detail").asString()).contains("đang được quét");

        document(document, "COMMERCIAL_INVOICE", 2, file("F1", 2, "CLEAN") + "," + file("F2", 2, "INFECTED"));
        MvcResult infected = run(document);
        assertStatus(infected, 422);
        assertThat(body(infected).path("detail").asString()).contains("mã độc");
        assertThat(HTTP.requests("/tep")).isEmpty();
        assertNothingSentOut();
    }

    @Test
    void unreadableRunDoesNotDisableCrossCheckButNewerVersionReplacesOlder() throws Exception {
        claude("USD", "1,250.00", "CF-01", null, "90");
        assertStatus(run(document), 201);
        claudeText("không đọc được");
        assertStatus(run(document), 201);

        UUID packing = Ids.newUuidV7();
        document(packing, "PACKING_LIST", 1, file("F1", 1, "CLEAN"));
        claude(null, null, "CF-01", null, "100");
        assertThat(body(run(packing)).path("findings").findValuesAsString("code"))
                .containsExactly("CROSS_DOCUMENT_QUANTITY");

        // Hóa đơn đã sang phiên bản 3 mà chưa đọc được: không so với số liệu của phiên bản 2 nữa.
        document(document, "COMMERCIAL_INVOICE", 3, file("F1", 3, "CLEAN"));
        claudeText("không đọc được");
        assertStatus(run(document), 201);
        claude(null, null, "CF-01", null, "100");
        assertThat(body(run(packing)).path("result").asString()).isEqualTo("MATCHED");
    }

    @Test
    void productNameFromMasterHelpsMatchingAndItsFailureIsTolerated() throws Exception {
        claude("USD", "1250", null, "Cà phê hạt", "100");
        assertThat(body(run(document)).path("result").asString()).isEqualTo("INCONCLUSIVE");

        HTTP.reply("/api/master/v1/products", 200, "{\"items\":[{\"sku\":\"CF-01\",\"name\":\"Cà phê hạt\"}]}");
        assertThat(body(run(document)).path("result").asString()).isEqualTo("MATCHED");
    }

    @Test
    void orderValuesAreHiddenWithoutOrderRead() throws Exception {
        HTTP.reply("/api/trade/v1/orders/" + order, 200, """
                {"id":"%s","currency":"USD","totalAmount":"7777.0000","lines":[
                 {"productSku":"CF-01","quantity":"8888.0000","unitPrice":"99.0000","lineTotal":"6666.0000"},
                 {"productSku":"SECRET-02","quantity":"5.0000","unitPrice":"1.0000","lineTotal":"5.0000"}]}"""
                .formatted(order));
        String viewer = newUser("document:read", "document:download");

        MvcResult created = run("{\"documentId\":\"" + document + "\"}", viewer);
        assertStatus(created, 201);
        MvcResult hidden = list(viewer);
        MvcResult full = list(user);

        String[] codes = {"QUANTITY", "UNIT_PRICE", "LINE_TOTAL", "LINE_MISSING", "TOTAL"};
        for (JsonNode check : new JsonNode[] {body(created), body(hidden).path(0)}) {
            assertThat(check.path("result").asString()).isEqualTo("MISMATCHED");
            assertThat(check.path("extractedTotal").asString()).isEqualTo("1,250.00");
            assertThat(check.path("findings").findValuesAsString("code")).containsExactly(codes);
            assertThat(check.path("findings")).allMatch(f -> f.path("expected").isNull());
            assertThat(check.path("findings").path(0).path("actual").asString()).isEqualTo("100");
            assertThat(check.path("findings").toString()).doesNotContain("7777", "8888", "99", "6666", "SECRET-02");
        }
        // Người có order:read xem cùng bản lưu vẫn thấy đủ.
        JsonNode findings = body(full).path(0).path("findings");
        assertThat(findings.findValuesAsString("code")).containsExactly(codes);
        assertThat(findings.findValuesAsString("expected")).containsExactly("8888", "99", "6666", "SECRET-02", "7777");
    }

    @Test
    void skuOfTheOrderIsHiddenWhenNotPrintedOnTheDocument() throws Exception {
        HTTP.reply("/api/master/v1/products", 200, "{\"items\":[{\"sku\":\"CF-01\",\"name\":\"Cà phê hạt\"}]}");
        claude("USD", "1250", null, "Cà phê hạt", "90");
        run(document);

        JsonNode finding = body(list(newUser("document:read"))).path(0).path("findings").path(0);
        assertThat(finding.path("code").asString()).isEqualTo("QUANTITY");
        assertThat(finding.path("field").asString()).isEqualTo("lines.quantity");
        assertThat(finding.toString()).doesNotContain("CF-01");
    }

    @Test
    void unusableModelOutputIsInconclusiveNot500() throws Exception {
        for (String text : new String[] {"xin lỗi", "{\"lines\":[{\"quantity\":5}]}"}) {
            claudeText(text);
            MvcResult result = run(document);
            assertStatus(result, 201);
            assertThat(body(result).path("result").asString()).isEqualTo("INCONCLUSIVE");
            assertThat(body(result).path("findings").findValuesAsString("code")).containsExactly("UNREADABLE");
        }
    }

    @Test
    void providerFailureIs503AndAudited() throws Exception {
        HTTP.reply(CLAUDE, 500, "{}");
        assertStatus(run(document), 503);
        assertThat(count("SELECT count(*) FROM outbox_event WHERE payload::text LIKE ? AND payload::text LIKE '%FAILED%'",
                "%" + document + "%")).isEqualTo(1);
        assertThat(count("SELECT count(*) FROM platform.document_check WHERE document_id = ?", document)).isZero();
    }

    @Test
    void deniedOrMissingDocumentSendsNothingAndHidesHistory() throws Exception {
        assertStatus(run(document), 201);
        HTTP.received.clear();
        for (int status : new int[] {403, 404}) {
            HTTP.reply("/api/logistics/v1/documents/" + document, status, "{}");
            assertStatus(run(document), status);
            assertStatus(list(user), status);
        }
        assertNothingSentOut();
    }

    @Test
    void orderNotVisibleSendsNothing() throws Exception {
        HTTP.reply("/api/trade/v1/orders/" + order, 403, "{}");
        assertStatus(run(document), 403);
        assertThat(HTTP.requests("/tep")).isEmpty();
        assertNothingSentOut();
    }

    @Test
    void wrongTypeUncleanFileUnsupportedFileAndBadBodyAre422() throws Exception {
        document(document, "BILL_OF_LADING", 1, file("F1", 1, "CLEAN"));
        assertStatus(run(document), 422);
        // Phiên bản hiện tại chưa có tệp sạch; tệp sạch của phiên bản cũ không được dùng.
        document(document, "COMMERCIAL_INVOICE", 2, file("F1", 1, "CLEAN") + "," + file("F2", 2, "INFECTED"));
        assertStatus(run(document), 422);
        document(document, "COMMERCIAL_INVOICE", 1, file("F1", 1, "CLEAN"));
        HTTP.reply("/tep", 200, "không phải pdf");
        assertStatus(run(document), 422);
        assertStatus(run("{}", user), 422);
        assertStatus(run("{\"documentId\":\"" + document + "\",\"provider\":\"gemini\"}", user), 422);
        assertNothingSentOut();
    }

    @Test
    void partnersAndMissingPermissionAre403() throws Exception {
        String sub = "sub-check-partner-" + Ids.newUuidV7();
        grant(sub, partnerUser(Ids.newUuidV7(), sub, Set.of("document:read", "document:download"), partner));
        assertStatus(run("{\"documentId\":\"" + document + "\"}", partnerBearer(sub)), 403);
        assertStatus(list(partnerBearer(sub)), 403);
        assertStatus(call(MockMvcRequestBuilders.get(PATH + "/status"), partnerBearer(sub)), 403);
        assertStatus(run("{\"documentId\":\"" + document + "\"}", newUser("document:read")), 403);
        assertThat(HTTP.received).isEmpty();
    }

    @Test
    void statusIsOnWhenConfigured() throws Exception {
        assertThat(body(call(MockMvcRequestBuilders.get(PATH + "/status"), user)).path("enabled").asBoolean())
                .isTrue();
    }

    @Test
    void percentEncodedPathSharesTheRunLimit() throws Exception {
        URI encoded = URI.create(PATH.replace("document-checks", "%64ocument-checks"));
        for (int i = 0; i < DocumentCheckConfig.RUNS_PER_MINUTE; i++) {
            assertStatus(call(MockMvcRequestBuilders.post(encoded).contentType(MediaType.APPLICATION_JSON)
                    .content("{}"), user), 422);
        }
        assertStatus(call(MockMvcRequestBuilders.post(encoded).contentType(MediaType.APPLICATION_JSON)
                .content("{}"), user), 429);
        assertStatus(run(document), 429);
        assertNothingSentOut();
    }

    @Test
    void eleventhRunInAMinuteIs429ButHistoryStillWorks() throws Exception {
        for (int i = 0; i < 12; i++) {
            assertStatus(list(user), 200);
        }
        for (int i = 0; i < DocumentCheckConfig.RUNS_PER_MINUTE; i++) {
            assertStatus(run("{}", user), 422);
        }
        assertStatus(run(document), 429);
        assertStatus(list(user), 200);
        assertNothingSentOut();
        // Hạn mức theo từng người dùng.
        assertStatus(run("{}", newUser("document:download")), 422);
    }
}
