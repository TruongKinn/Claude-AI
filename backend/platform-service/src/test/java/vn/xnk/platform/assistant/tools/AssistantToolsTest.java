package vn.xnk.platform.assistant.tools;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.AssistantTool;
import vn.xnk.platform.assistant.DownstreamClient;

class AssistantToolsTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String TOKEN = "tok";
    private final DownstreamClient client = mock(DownstreamClient.class);
    private final AssistantProperties props = new AssistantProperties("k", "m", "http://c", 5, 8000, 20, 4000,
            "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gk", "gm", "http://g", "");
    private final List<AssistantTool> tools = AssistantTools.all(client, props, JSON);

    private AssistantTool tool(String name) {
        return tools.stream().filter(t -> t.name().equals(name)).findFirst().orElseThrow();
    }

    @Test
    void getToolsRejectNonUuidWithoutCallingDownstream() {
        for (String name : List.of("get_contract", "get_order", "get_shipment")) {
            assertThatThrownBy(() -> tool(name).execute(JSON.readTree("{\"id\":\"../etc/passwd\"}"), TOKEN))
                    .isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> tool(name).execute(JSON.readTree("{}"), TOKEN))
                    .isInstanceOf(IllegalArgumentException.class);
        }
        verifyNoInteractions(client);
    }

    @Test
    void searchOrdersClampsLimitTo20() {
        when(client.get(any(), any(), any(), any())).thenReturn("{}");

        tool("search_orders").execute(JSON.readTree("{\"limit\":500,\"status\":\"APPROVED\"}"), TOKEN);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, String>> query = ArgumentCaptor.forClass(Map.class);
        verify(client).get(eq("http://trade"), eq("/api/trade/v1/orders"), query.capture(), eq(TOKEN));
        assertThat(query.getValue()).containsEntry("limit", "20").containsEntry("status", "APPROVED");
    }

    @Test
    void searchToolsAlwaysSendLimit() {
        when(client.get(any(), any(), any(), any())).thenReturn("{}");
        tool("search_shipments").execute(JSON.readTree("{}"), TOKEN);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, String>> query = ArgumentCaptor.forClass(Map.class);
        verify(client).get(eq("http://logistics"), eq("/api/logistics/v1/shipments"), query.capture(), eq(TOKEN));
        assertThat(query.getValue().get("limit")).isEqualTo("20");
    }

    @Test
    void lookupExchangeRateForwardsParameters() {
        when(client.get(any(), any(), any(), any())).thenReturn("{\"rate\":1}");

        String out = tool("lookup_exchange_rate").execute(
                JSON.readTree("{\"currency\":\"USD\",\"date\":\"2026-12-01\"}"), TOKEN);

        assertThat(out).isEqualTo("{\"rate\":1}");
        verify(client).get("http://finance", "/api/finance/v1/exchange-rates/lookup",
                Map.of("currency", "USD", "date", "2026-12-01"), TOKEN);
    }

    @Test
    void invalidParametersAreRejectedWithoutCalling() {
        assertThatThrownBy(() -> tool("lookup_exchange_rate").execute(JSON.readTree("{\"currency\":\"USD\"}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> tool("lookup_exchange_rate")
                .execute(JSON.readTree("{\"currency\":\"usd; drop\",\"date\":\"2026-12-01\"}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> tool("search_orders").execute(JSON.readTree("{\"partnerId\":\"x\"}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> tool("search_orders").execute(JSON.readTree("{\"status\":\"HACK\"}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(client);
    }

    @Test
    void impossibleDateIsRejectedLocallyWithoutNetworkCall() {
        assertThatThrownBy(() -> tool("lookup_exchange_rate")
                .execute(JSON.readTree("{\"currency\":\"USD\",\"date\":\"2026-13-45\"}"), TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(client);
    }

    @Test
    void getContractUsesIdInPath() {
        when(client.get(any(), any(), any(), any())).thenReturn("{}");
        String id = "123e4567-e89b-12d3-a456-426614174000";
        tool("get_contract").execute(JSON.readTree("{\"id\":\"" + id + "\"}"), TOKEN);
        verify(client).get("http://trade", "/api/trade/v1/contracts/" + id, Map.of(), TOKEN);
    }

    @Test
    void everySchemaIsClosedObject() {
        for (AssistantTool t : tools) {
            assertThat(t.inputSchema().get("type").asString()).isEqualTo("object");
            assertThat(t.inputSchema().get("additionalProperties").asBoolean(true)).isFalse();
        }
    }
}
