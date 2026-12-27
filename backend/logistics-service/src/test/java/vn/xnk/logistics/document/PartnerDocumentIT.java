package vn.xnk.logistics.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.logistics.storage.ObjectStorageClient;
import vn.xnk.logistics.support.EventSchemas;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * F4: đối tác tạo, tải tệp, nộp chứng từ của mình; nhân viên duyệt hoặc từ chối nhưng không sửa. Tài khoản đối tác
 * không có phạm vi chi nhánh. Kho tệp được giả lập nên không cần MinIO.
 */
class PartnerDocumentIT extends LogisticsIntegrationTest {

    private static final Set<String> DOI_TAC = PermissionMatrix.load().permissionsOf("DOI_TAC");
    private static final Set<String> STAFF = Set.of("document:read", "document:create", "document:update",
            "document:submit", "document:approve");
    private static final ObjectMapper JSON = new ObjectMapper();

    @MockitoBean
    private ObjectStorageClient storage;

    private UUID branch;
    private UUID partnerA;
    private UUID orderA;
    private UUID orderB;
    private String tokenA;
    private String tokenB;
    private String staff;

    @BeforeEach
    void fixtures() {
        branch = insertBranch();
        partnerA = UUID.randomUUID();
        UUID partnerB = UUID.randomUUID();
        orderA = insertRefOrder(partnerA, branch, "USD");
        orderB = insertRefOrder(partnerB, branch, "USD");
        tokenA = register(partner(sub(), DOI_TAC, partnerA));
        tokenB = register(partner(sub(), DOI_TAC, partnerB));
        staff = register(internal(sub(), STAFF, branch));
    }

    @Test
    void partnerCreatesUploadsSubmitsAndResubmitsAfterRejection() throws Exception {
        UUID doc = create(tokenA, orderA);
        assertThat(jdbc.queryForObject("SELECT branch_id FROM document WHERE id = ?", UUID.class, doc))
                .isEqualTo(branch);

        // Chưa có tệp, rồi có tệp chưa quét: đều chưa nộp được.
        submit(tokenA, doc, 0).andExpect(status().isUnprocessableEntity());
        upload(tokenA, "/partner-documents/", doc).andExpect(status().isCreated())
                .andExpect(jsonPath("$.scanStatus").value("PENDING"))
                .andExpect(jsonPath("$.version").value(1));
        verify(storage).put(startsWith("pending/"), any(), anyString());
        submit(tokenA, doc, 0).andExpect(status().isUnprocessableEntity());

        markFilesClean(doc);
        submit(tokenA, doc, 0).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SUBMITTED"));
        String event = jdbc.queryForObject("SELECT payload::text FROM outbox_event WHERE event_type = "
                + "'document.submitted' AND key = ?", String.class, doc.toString());
        JsonNode envelope = JSON.readTree(event);
        assertThat(EventSchemas.validate("document.submitted", envelope)).isEmpty();
        assertThat(envelope.path("payload").path("partnerId").asString()).isEqualTo(partnerA.toString());
        assertThat(countChangeAudit(doc, "document.partner_submit")).isEqualTo(1);
        upload(tokenA, "/partner-documents/", doc).andExpect(status().isConflict());

        mvc.perform(as(staff, post(API + "/documents/{id}/reject", doc)).header("If-Match", "\"1\"")
                        .contentType("application/json").content("{\"reason\":\"mờ chữ\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.source").value("PARTNER"));
        upload(tokenA, "/partner-documents/", doc).andExpect(status().isCreated())
                .andExpect(jsonPath("$.version").value(2));
        markFilesClean(doc);
        submit(tokenA, doc, 2).andExpect(status().isOk()).andExpect(jsonPath("$.currentVersion").value(2));

        mvc.perform(as(staff, post(API + "/documents/{id}/approve", doc)).header("If-Match", "\"3\""))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"));
    }

    @Test
    void customsDeclarationAndForeignOrderAreRefused() throws Exception {
        createRequest(tokenA, orderA, "CUSTOMS_DECLARATION").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors[0].field").value("type"));
        createRequest(tokenA, orderB, "PACKING_LIST").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM document WHERE order_id IN (?, ?)", Long.class, orderA,
                orderB)).isZero();
    }

    /** Review Focus 4: chứng từ của đối tác khác và chứng từ nội bộ (kể cả của cùng đối tác) đều là 404. */
    @Test
    void writingToAnotherPartnersOrAnInternalDocumentIsNotFoundAndChangesNothing() throws Exception {
        UUID ofB = create(tokenB, orderB);
        UUID internalOfA = insertDocument(orderA, partnerA, branch, "DRAFT", UUID.randomUUID(), null);
        for (UUID doc : new UUID[] {ofB, internalOfA}) {
            insertFile(doc, 1, "CLEAN", UUID.randomUUID());
            submit(tokenA, doc, 0).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("NOT_FOUND"));
            upload(tokenA, "/partner-documents/", doc).andExpect(status().isNotFound());

            assertThat(jdbc.queryForObject("SELECT status FROM document WHERE id = ?", String.class, doc))
                    .isEqualTo("DRAFT");
            assertThat(documentVersion(doc)).isZero();
            assertThat(jdbc.queryForObject("SELECT count(*) FROM document_file WHERE document_id = ?", Long.class,
                    doc)).isEqualTo(1);
        }
        verify(storage, never()).put(anyString(), any(), anyString());
    }

    @Test
    void staffCannotEditUploadToOrSubmitAPartnerDocument() throws Exception {
        UUID doc = create(tokenA, orderA);
        insertFile(doc, 1, "CLEAN", UUID.randomUUID());

        mvc.perform(as(staff, patch(API + "/documents/{id}", doc)).header("If-Match", "\"0\"")
                        .contentType("application/json")
                        .content("{\"type\":\"PACKING_LIST\",\"orderId\":\"" + orderA + "\"}"))
                .andExpect(status().isConflict());
        upload(staff, "/documents/", doc).andExpect(status().isConflict());
        mvc.perform(as(staff, post(API + "/documents/{id}/submit", doc)).header("If-Match", "\"0\""))
                .andExpect(status().isConflict());

        assertThat(jdbc.queryForObject("SELECT type || status FROM document WHERE id = ?", String.class, doc))
                .isEqualTo("COMMERCIAL_INVOICEDRAFT");
    }

    @Test
    void theOnlyActiveShipmentOfTheOrderIsLinkedOnSubmitAndCountedAfterApproval() throws Exception {
        UUID shipment = insertShipment(orderA, partnerA, branch, "ARRIVED");
        insertShipment(orderA, partnerA, branch, "CANCELLED");
        UUID doc = submitted(orderA);
        assertThat(shipmentOf(doc)).isEqualTo(shipment);
        assertThat(countChangeAudit(doc, "document.link_shipment")).isEqualTo(1);

        approve(doc).andExpect(status().isOk()).andExpect(jsonPath("$.shipmentId").value(shipment.toString()));
        assertThat(countChangeAudit(doc, "document.link_shipment")).isEqualTo(1);
        String viewer = register(internal(sub(), Set.of("shipment:read"), branch));
        mvc.perform(get(API + "/shipments/{id}/document-check", shipment).header("Authorization", "Bearer " + viewer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].type").value("COMMERCIAL_INVOICE"))
                .andExpect(jsonPath("$.items[0].state").value("APPROVED"));
    }

    @Test
    void aShipmentCreatedAfterSubmissionIsLinkedOnApproval() throws Exception {
        UUID doc = submitted(orderA);
        assertThat(shipmentOf(doc)).isNull();

        UUID shipment = insertShipment(orderA, partnerA, branch, "PLANNED");
        approve(doc).andExpect(status().isOk());
        assertThat(shipmentOf(doc)).isEqualTo(shipment);
        assertThat(countChangeAudit(doc, "document.link_shipment")).isEqualTo(1);
    }

    @Test
    void severalActiveShipmentsLeaveTheLinkEmpty() throws Exception {
        insertShipment(orderA, partnerA, branch, "PLANNED");
        insertShipment(orderA, partnerA, branch, "ARRIVED");
        UUID doc = submitted(orderA);
        approve(doc).andExpect(status().isOk());

        assertThat(shipmentOf(doc)).isNull();
        assertThat(countChangeAudit(doc, "document.link_shipment")).isZero();
    }

    @Test
    void internalDocumentsAreNeverLinkedAutomatically() throws Exception {
        insertShipment(orderA, partnerA, branch, "ARRIVED");
        UUID doc = insertDocument(orderA, partnerA, branch, "DRAFT", UUID.randomUUID(), null);
        insertFile(doc, 1, "CLEAN", UUID.randomUUID());
        mvc.perform(as(staff, post(API + "/documents/{id}/submit", doc)).header("If-Match", "\"0\""))
                .andExpect(status().isOk());
        String approver = register(internal(sub(), STAFF, branch));
        mvc.perform(as(approver, post(API + "/documents/{id}/approve", doc)).header("If-Match", "\"1\""))
                .andExpect(status().isOk());

        assertThat(shipmentOf(doc)).isNull();
    }

    /** Chứng từ duyệt trước khi có lô: tạo lô qua API thì được gắn; chứng từ nội bộ giữ nguyên. */
    @Test
    void creatingTheOnlyShipmentLinksExistingPartnerDocuments() throws Exception {
        UUID doc = submitted(orderA);
        approve(doc).andExpect(status().isOk());
        UUID internal = insertDocument(orderA, partnerA, branch, "APPROVED", UUID.randomUUID(), null);
        UUID ofB = create(tokenB, orderB);

        UUID shipment = createShipment(orderA);

        assertThat(shipmentOf(doc)).isEqualTo(shipment);
        assertThat(countChangeAudit(doc, "document.link_shipment")).isEqualTo(1);
        assertThat(shipmentOf(internal)).isNull();
        assertThat(shipmentOf(ofB)).isNull();

        // Lô thứ hai của đơn: liên kết đang có không đổi.
        createShipment(orderA);
        assertThat(shipmentOf(doc)).isEqualTo(shipment);
        assertThat(countChangeAudit(doc, "document.link_shipment")).isEqualTo(1);
    }

    @Test
    void creatingASecondActiveShipmentLeavesUnlinkedDocumentsEmpty() throws Exception {
        UUID doc = submitted(orderA);
        insertShipment(orderA, partnerA, branch, "BOOKED");

        createShipment(orderA);
        assertThat(shipmentOf(doc)).isNull();
    }

    @Test
    void aLinkToACancelledShipmentMovesToTheReplacementShipment() throws Exception {
        UUID cancelled = insertShipment(orderA, partnerA, branch, "BOOKED");
        UUID approved = submitted(orderA);
        approve(approved).andExpect(status().isOk());
        UUID pending = submitted(orderA);
        assertThat(shipmentOf(approved)).isEqualTo(cancelled);
        assertThat(shipmentOf(pending)).isEqualTo(cancelled);
        jdbc.update("UPDATE shipment SET status = 'CANCELLED' WHERE id = ?", cancelled);

        // Chèn thẳng lô thay thế để chỉ bước duyệt chuyển liên kết.
        UUID replacement = insertShipment(orderA, partnerA, branch, "PLANNED");
        approve(pending).andExpect(status().isOk());
        assertThat(shipmentOf(pending)).isEqualTo(replacement);
        assertThat(shipmentOf(approved)).isEqualTo(cancelled);

        jdbc.update("UPDATE shipment SET status = 'CANCELLED' WHERE id = ?", replacement);
        UUID created = createShipment(orderA);
        assertThat(shipmentOf(approved)).isEqualTo(created);
        assertThat(shipmentOf(pending)).isEqualTo(created);
    }

    @Test
    void cancellingOneOfTwoShipmentsLinksApprovedDocumentsToTheRemainingOne() throws Exception {
        UUID dropped = insertShipment(orderA, partnerA, branch, "BOOKED");
        UUID remaining = insertShipment(orderA, partnerA, branch, "ARRIVED");
        UUID doc = submitted(orderA);
        approve(doc).andExpect(status().isOk());
        assertThat(shipmentOf(doc)).isNull();

        String planner = register(internal(sub(), Set.of("shipment:read", "shipment:manage"), branch));
        mvc.perform(as(planner, post(API + "/shipments/{id}/status", dropped)).header("If-Match", "\"0\"")
                        .contentType("application/json").content("{\"toStatus\":\"CANCELLED\"}"))
                .andExpect(status().isOk());

        assertThat(shipmentOf(doc)).isEqualTo(remaining);
        assertThat(countChangeAudit(doc, "document.link_shipment")).isEqualTo(1);
    }

    private UUID createShipment(UUID order) throws Exception {
        String planner = register(internal(sub(), Set.of("shipment:read", "shipment:manage"), branch));
        String body = mvc.perform(as(planner, post(API + "/shipments")).contentType("application/json")
                        .content("{\"orderId\":\"" + order + "\",\"mode\":\"SEA\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JSON.readTree(body).path("id").asString());
    }

    private UUID submitted(UUID order) throws Exception {
        UUID doc = create(tokenA, order);
        insertFile(doc, 1, "CLEAN", UUID.randomUUID());
        submit(tokenA, doc, 0).andExpect(status().isOk());
        return doc;
    }

    private ResultActions approve(UUID doc) throws Exception {
        return mvc.perform(as(staff, post(API + "/documents/{id}/approve", doc)).header("If-Match", "\"1\""));
    }

    private UUID shipmentOf(UUID doc) {
        return jdbc.queryForObject("SELECT shipment_id FROM document WHERE id = ?", UUID.class, doc);
    }

    /** Cấp nhầm quyền cho nhân viên nội bộ vẫn không dùng được endpoint của đối tác. */
    @Test
    void internalAccountsAreRefusedEvenWithThePermission() throws Exception {
        String misgranted = register(internal(sub(), Set.of("document:partner_submit"), branch));
        createRequest(misgranted, orderA, "PACKING_LIST").andExpect(status().isForbidden());
        submit(misgranted, create(tokenA, orderA), 0).andExpect(status().isForbidden());
    }

    @Test
    void createAndSubmitNeedAnIdempotencyKey() throws Exception {
        mvc.perform(post(API + "/partner-documents").header("Authorization", "Bearer " + tokenA)
                        .contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REQUIRED"));
        mvc.perform(post(API + "/partner-documents/{id}/submit", UUID.randomUUID())
                        .header("Authorization", "Bearer " + tokenA).header("If-Match", "\"0\""))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REQUIRED"));
    }

    private UUID create(String token, UUID order) throws Exception {
        String body = createRequest(token, order, "COMMERCIAL_INVOICE").andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("PARTNER"))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(JSON.readTree(body).path("id").asString());
    }

    private ResultActions createRequest(String token, UUID order, String type) throws Exception {
        return mvc.perform(as(token, post(API + "/partner-documents")).contentType("application/json")
                .content("{\"type\":\"" + type + "\",\"orderId\":\"" + order + "\",\"note\":\"bản gốc\"}"));
    }

    private ResultActions submit(String token, UUID doc, long version) throws Exception {
        return mvc.perform(as(token, post(API + "/partner-documents/{id}/submit", doc))
                .header("If-Match", "\"" + version + "\""));
    }

    private ResultActions upload(String token, String path, UUID doc) throws Exception {
        return mvc.perform(multipart(API + path + doc + "/files")
                .file(new MockMultipartFile("file", "hoa-don.pdf", "application/pdf",
                        "%PDF-1.4\n%%EOF\n".getBytes(StandardCharsets.US_ASCII)))
                .header("Authorization", "Bearer " + token));
    }

    private void markFilesClean(UUID doc) {
        jdbc.update("UPDATE document_file SET scan_status = 'CLEAN' WHERE document_id = ?", doc);
    }

    private static MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder builder) {
        return builder.header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", UUID.randomUUID().toString());
    }
}
