package vn.xnk.platform.assistant.tools;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.AssistantTypes.DraftOrder;
import vn.xnk.platform.assistant.DownstreamClient;
import vn.xnk.platform.assistant.DownstreamDeniedException;

class DraftOrderToolTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String TOKEN = "tok";
    private static final String CONTRACTS = "/api/trade/v1/contracts";
    private static final UUID CONTRACT_ID = UUID.randomUUID();
    private static final UUID PARTNER_ID = UUID.randomUUID();
    private static final UUID BRANCH_ID = UUID.randomUUID();
    private static final UUID PRODUCT_ID = UUID.randomUUID();

    private final DownstreamClient client = mock(DownstreamClient.class);
    private final AssistantProperties props = new AssistantProperties("k", "m", "http://c", 5, 8000, 20, 4000,
            "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gk", "gm", "http://g", "");
    private final DraftOrderTool tool = new DraftOrderTool(client, props, JSON);

    private static String contract(UUID id, String no, String status, String currency) {
        return "{\"id\":\"" + id + "\",\"no\":\"" + no + "\",\"partnerId\":\"" + PARTNER_ID + "\",\"branchId\":\""
                + BRANCH_ID + "\",\"direction\":\"EXPORT\",\"currency\":\"" + currency + "\",\"status\":\"" + status
                + "\",\"signedDate\":\"2026-01-05\"}";
    }

    private static String page(String... contracts) {
        return "{\"items\":[" + String.join(",", contracts) + "],\"nextCursor\":null}";
    }

    private void listReturns(String... contracts) {
        when(client.get(eq("http://trade"), eq(CONTRACTS), anyMap(), eq(TOKEN))).thenReturn(page(contracts));
    }

    private static JsonNode in(String json) {
        return JSON.readTree(json);
    }

    private static String line(String qty, String price) {
        return "{\"productId\":\"" + PRODUCT_ID + "\",\"quantity\":\"" + qty + "\""
                + (price == null ? "" : ",\"unitPrice\":\"" + price + "\"") + "}";
    }

    private JsonNode run(String json) {
        return JSON.readTree(tool.execute(in(json), TOKEN));
    }

    @Test
    void missingLinesIsReportedAndNoOrderLinesAreInvented() {
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"));

        JsonNode out = run("{\"contractNo\":\"HD-1\"}");

        assertThat(out.path("draft").path("missingFields")).extracting(JsonNode::asString).contains("lines");
        assertThat(out.path("draft").path("lines")).isEmpty();
        assertThat(out.path("draft").path("orderDate").asString()).isEqualTo(LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toString());
    }

    @Test
    void missingContractReportsContractNoWithoutCallingDownstream() {
        JsonNode out = run("{\"lines\":[" + line("5", "1.5") + "]}");

        assertThat(out.path("draft").isMissingNode() || out.path("draft").isNull()).isTrue();
        assertThat(out.path("missingFields")).extracting(JsonNode::asString).contains("contractNo");
        verifyNoInteractions(client);
    }

    @Test
    void badQuantityPatternIsRejected() {
        for (String qty : new String[] {"1e3", "12.12345", "-1", "abc", "1,5", "1234567890123456", ""}) {
            assertThatThrownBy(() -> tool.execute(
                    in("{\"contractNo\":\"HD-1\",\"lines\":[" + line(qty, "1.0") + "]}"), TOKEN))
                    .as("quantity=%s", qty)
                    .isInstanceOf(IllegalArgumentException.class);
        }
        verifyNoInteractions(client);
    }

    @Test
    void missingUnitPriceStaysMissingAndIsNeverDefaulted() {
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"));

        JsonNode out = run("{\"contractNo\":\"HD-1\",\"lines\":[" + line("500", null) + "]}");

        JsonNode draft = out.path("draft");
        assertThat(draft.path("missingFields")).extracting(JsonNode::asString).contains("unitPrice");
        assertThat(draft.path("lines").get(0).path("unitPrice").isMissingNode()).isTrue();
        assertThat(draft.path("lines").get(0).path("lineTotal").isMissingNode()).isTrue();
        assertThat(draft.path("totalAmount").isMissingNode()).isTrue();
    }

    @Test
    void contractThatIsNotApprovedIsRejected() {
        when(client.get("http://trade", CONTRACTS + "/" + CONTRACT_ID, Map.of(), TOKEN))
                .thenReturn(contract(CONTRACT_ID, "HD-1", "DRAFT", "USD"));

        assertThatThrownBy(() -> tool.execute(in("{\"contractId\":\"" + CONTRACT_ID + "\",\"lines\":["
                + line("1", "1") + "]}"), TOKEN)).isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("APPROVED");
    }

    @Test
    void moreThanFiftyLinesIsRejectedBeforeAnyDownstreamCall() {
        StringBuilder lines = new StringBuilder();
        for (int i = 0; i < 51; i++) {
            lines.append(i == 0 ? "" : ",").append(line("1", "1"));
        }

        assertThatThrownBy(() -> tool.execute(in("{\"contractNo\":\"HD-1\",\"lines\":[" + lines + "]}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("50");
        verifyNoInteractions(client);
    }

    @Test
    void exactlyFiftyLinesIsAccepted() {
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"));
        StringBuilder lines = new StringBuilder();
        for (int i = 0; i < 50; i++) {
            lines.append(i == 0 ? "" : ",").append(line("1", "1"));
        }

        JsonNode out = run("{\"contractNo\":\"HD-1\",\"lines\":[" + lines + "]}");

        assertThat(out.path("draft").path("lines")).hasSize(50);
    }

    @Test
    void duplicateContractNumbersReturnCandidatesAndNeverPickOne() {
        UUID other = UUID.randomUUID();
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"), contract(other, "HD-1", "APPROVED", "EUR"));

        JsonNode out = run("{\"contractNo\":\"HD-1\",\"lines\":[" + line("5", "2") + "]}");

        assertThat(out.path("draft").isMissingNode() || out.path("draft").isNull()).isTrue();
        assertThat(out.path("candidates")).hasSize(2);
        assertThat(out.path("candidates").get(0).path("id").asString()).isEqualTo(CONTRACT_ID.toString());
        assertThat(out.path("candidates").get(1).path("id").asString()).isEqualTo(other.toString());
    }

    @Test
    void contractNumberMatchesExactlyNotBySubstring() {
        listReturns(contract(CONTRACT_ID, "HD-10", "APPROVED", "USD"));

        assertThatThrownBy(() -> tool.execute(in("{\"contractNo\":\"HD-1\",\"lines\":[" + line("5", "2") + "]}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void lineCurrencyMustMatchContractCurrency() {
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"));

        assertThatThrownBy(() -> tool.execute(in("{\"contractNo\":\"HD-1\",\"lines\":[{\"productId\":\"" + PRODUCT_ID
                + "\",\"quantity\":\"1\",\"unitPrice\":\"2\",\"currency\":\"EUR\"}]}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("USD");
    }

    @Test
    void happyPathComputesTotalsAndOnlyEverReadsApprovedContracts() {
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"));

        JsonNode out = run("{\"contractNo\":\"HD-1\",\"orderDate\":\"2026-12-01\",\"lines\":["
                + line("500", "12") + "," + line("2.5", "10.1234") + "]}");

        JsonNode draft = out.path("draft");
        assertThat(draft.path("contractId").asString()).isEqualTo(CONTRACT_ID.toString());
        assertThat(draft.path("contractNo").asString()).isEqualTo("HD-1");
        assertThat(draft.path("partnerId").asString()).isEqualTo(PARTNER_ID.toString());
        assertThat(draft.path("branchId").asString()).isEqualTo(BRANCH_ID.toString());
        assertThat(draft.path("currency").asString()).isEqualTo("USD");
        assertThat(draft.path("orderDate").asString()).isEqualTo("2026-12-01");
        assertThat(draft.path("lines").get(0).path("lineTotal").asString()).isEqualTo("6000.0000");
        assertThat(draft.path("lines").get(1).path("lineTotal").asString()).isEqualTo("25.3085");
        assertThat(draft.path("totalAmount").asString()).isEqualTo("6025.3085");
        assertThat(draft.path("missingFields")).isEmpty();

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, String>> query = ArgumentCaptor.forClass(Map.class);
        verify(client).get(eq("http://trade"), eq(CONTRACTS), query.capture(), eq(TOKEN));
        assertThat(query.getValue()).containsEntry("status", "APPROVED");
        verifyNoMoreInteractions(client);
    }

    @Test
    void invalidInputsAreRejected() {
        for (String bad : new String[] {
                "{\"contractNo\":\"HD-1\",\"orderDate\":\"01/12/2026\"}",
                "{\"contractId\":\"../etc\"}",
                "{\"contractNo\":\"HD-1\",\"lines\":[{\"productId\":\"x\",\"quantity\":\"1\",\"unitPrice\":\"1\"}]}",
                "{\"contractNo\":\"HD-1\",\"lines\":[{\"productId\":\"" + PRODUCT_ID
                        + "\",\"quantity\":\"1\",\"unitPrice\":\"abc\"}]}",
                "{\"contractNo\":\"HD-1\",\"lines\":\"x\"}"}) {
            assertThatThrownBy(() -> tool.execute(in(bad), TOKEN)).as(bad)
                    .isInstanceOf(IllegalArgumentException.class);
        }
        verifyNoInteractions(client);
    }

    @Test
    void downstreamDenialPropagatesSoNoDraftIsBuilt() {
        when(client.get(anyString(), anyString(), anyMap(), any())).thenThrow(new DownstreamDeniedException(403));

        assertThatThrownBy(() -> tool.execute(in("{\"contractNo\":\"HD-1\",\"lines\":[" + line("1", "1") + "]}"), TOKEN))
                .isInstanceOf(DownstreamDeniedException.class);
    }

    @Test
    void auditInputNeverContainsLineContentsOnlyLength() {
        String raw = "{\"contractNo\":\"HD-1\",\"lines\":[" + line("98765", "4321.5") + "]}";

        String audited = tool.auditInput(raw);

        assertThat(audited).doesNotContain("98765", "4321.5", PRODUCT_ID.toString(), "HD-1");
        assertThat(audited).contains(Integer.toString(raw.length()));
    }

    @Test
    void extractDraftReturnsDraftOnlyForDraftOutputs() {
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"));
        String out = tool.execute(in("{\"contractNo\":\"HD-1\",\"lines\":[" + line("2", "3") + "]}"), TOKEN);

        DraftOrder draft = tool.extractDraft(out);

        assertThat(draft).isNotNull();
        assertThat(draft.contractNo()).isEqualTo("HD-1");
        assertThat(draft.lines()).hasSize(1);
        assertThat(draft.lines().get(0).quantity()).isEqualTo("2");
        assertThat(draft.totalAmount()).isEqualTo("6.0000");
        assertThat(tool.extractDraft("{\"candidates\":[]}")).isNull();
        assertThat(tool.extractDraft("không phải json")).isNull();
    }

    @Test
    void declaresStrictSchemaWithoutExtraProperties() {
        assertThat(tool.name()).isEqualTo("draft_order");
        assertThat(tool.inputSchema().path("additionalProperties").asBoolean(true)).isFalse();
        assertThat(tool.inputSchema().path("properties").has("lines")).isTrue();
    }

    @Test
    void negativeUnitPriceIsRejected() {
        assertThatThrownBy(() -> tool.execute(
                in("{\"contractNo\":\"HD-1\",\"lines\":[" + line("2", "-1.5") + "]}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(client);
    }

    @Test
    void draftJsonOmitsNullFieldsInsteadOfWritingNull() {
        listReturns(contract(CONTRACT_ID, "HD-1", "APPROVED", "USD"));

        String out = tool.execute(in("{\"contractNo\":\"HD-1\",\"lines\":[" + line("2", null) + "]}"), TOKEN);
        JsonNode draft = JSON.readTree(out).path("draft");

        assertThat(draft.has("totalAmount")).isFalse();
        assertThat(draft.path("lines").get(0).has("unitPrice")).isFalse();
        assertThat(draft.path("lines").get(0).has("lineTotal")).isFalse();
    }
}
