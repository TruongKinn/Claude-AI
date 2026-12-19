package vn.xnk.logistics.dashboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** Chứng từ theo trạng thái: đủ mọi trạng thái, đúng phạm vi chi nhánh và đối tác, đúng quyền. */
class DocumentDashboardIT extends LogisticsIntegrationTest {

    private static final String URL = API + "/dashboards/documents-by-status";
    private static final PermissionMatrix MATRIX = PermissionMatrix.load();
    private static final ObjectMapper JSON = new ObjectMapper();

    private UUID branchA;
    private UUID partnerB;

    @BeforeEach
    void fixtures() {
        branchA = UUID.randomUUID();
        UUID branchB = UUID.randomUUID();
        UUID partnerA = UUID.randomUUID();
        partnerB = UUID.randomUUID();
        UUID orderA = insertRefOrder(partnerA, branchA, "USD");
        UUID orderB = insertRefOrder(partnerB, branchB, "USD");
        UUID author = UUID.randomUUID();
        insertDocument(orderA, partnerA, branchA, "DRAFT", author, null);
        insertDocument(orderA, partnerA, branchA, "DRAFT", author, null);
        insertDocument(orderA, partnerA, branchA, "SUBMITTED", author, author);
        insertDocument(orderB, partnerB, branchB, "APPROVED", author, author);
    }

    @Test
    void countsDocumentsByStatusInTheCallersBranchAndListsEveryStatus() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("NV_CHUNG_TU"), branchA));

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isEqualTo(3);
        assertThat(countOf(body, "DRAFT")).isEqualTo(2);
        assertThat(countOf(body, "SUBMITTED")).isEqualTo(1);
        assertThat(countOf(body, "APPROVED")).isZero();
        assertThat(body.path("items")).hasSize(5);
        assertThat(body.path("items").get(0).path("status").asString()).isEqualTo("DRAFT");
    }

    @Test
    void partnerSeesOnlyItsOwnDocuments() throws Exception {
        String token = register(partner(sub(), Set.of("document:read"), partnerB));

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isEqualTo(1);
        assertThat(countOf(body, "APPROVED")).isEqualTo(1);
    }

    @Test
    void roleWithoutDocumentReadIsForbidden() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("THU_KHO"), branchA));

        mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    private JsonNode call(String token) throws Exception {
        String json = mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JSON.readTree(json);
    }

    private static long countOf(JsonNode body, String status) {
        for (JsonNode item : body.path("items")) {
            if (status.equals(item.path("status").asString())) {
                return item.path("count").asLong();
            }
        }
        throw new AssertionError("Thiếu trạng thái " + status);
    }
}
