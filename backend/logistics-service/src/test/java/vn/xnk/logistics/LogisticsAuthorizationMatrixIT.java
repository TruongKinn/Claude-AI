package vn.xnk.logistics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.AuthorizationMatrixSupport;
import vn.xnk.common.authz.AuthorizationMatrixSupport.MatrixCase;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Operation;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * Sinh ca từ {@code contracts/openapi/logistics-service.yaml} (permissions.md mục 6), phần {@code /documents},
 * {@code /partner-documents} và phí lưu container (các thao tác shipments, warehouses còn lại thuộc đợt sau). Mỗi ca dựng dữ liệu riêng, nên không phụ thuộc thứ tự chạy.
 * Ca tải tệp lên cần MinIO thật và chỉ chạy với -Pminio-it.
 */
class LogisticsAuthorizationMatrixIT extends LogisticsIntegrationTest {

    static final Path CONTRACT = Path.of("../../specs/001-xnk-trade-management/contracts/openapi/logistics-service.yaml");
    static final PermissionMatrix MATRIX = PermissionMatrix.load();
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Set<String> STORAGE_OPERATIONS = Set.of("setShipmentFreeTime", "setContainerMilestones",
            "getShipmentStorageCharges", "listStorageRisks");

    static List<MatrixCase> cases() throws IOException {
        List<Operation> documentOps = AuthorizationMatrixSupport.readOperations(CONTRACT).stream()
                .filter(op -> op.path().startsWith("/documents") || op.path().startsWith("/partner-documents")
                        || STORAGE_OPERATIONS.contains(op.operationId()))
                .toList();
        return AuthorizationMatrixSupport.generate(documentOps, MATRIX);
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void enforcesThePermissionMatrix(MatrixCase matrixCase) throws Exception {
        Operation op = matrixCase.operation();
        AuthorizationMatrixSupport.Expected expected = matrixCase.expected();
        Fixture fx = new Fixture(op.operationId());

        if (op.operationId().matches("upload(Partner)?DocumentFile") && expected == AuthorizationMatrixSupport.Expected.SUCCESS) {
            Assumptions.assumeTrue(Boolean.getBoolean("xnk.it.minio"),
                    "Ca tải lên cần MinIO thật: chạy với -Pminio-it.");
        }

        AccessContext actor = actorFor(matrixCase, fx);
        MvcResult result = mvc.perform(request(op, expected, fx, register(actor))).andReturn();
        int status = result.getResponse().getStatus();

        // Ghi không lọc theo danh sách: "ngoài phạm vi" với POST nghĩa là tham chiếu (đơn) không thuộc phạm vi, trả 404.
        AuthorizationMatrixSupport.Expected effective =
                expected == AuthorizationMatrixSupport.Expected.FILTERED && !op.method().equals("GET")
                        ? AuthorizationMatrixSupport.Expected.NOT_FOUND : expected;
        assertThat(effective.matches(status))
                .as("%s %s (%s): kỳ vọng %s nhưng nhận %d, thân: %s", op.method(), op.path(),
                        matrixCase.label(), effective, status, result.getResponse().getContentAsString())
                .isTrue();
        if (expected == AuthorizationMatrixSupport.Expected.FILTERED) {
            assertThat(result.getResponse().getContentAsString()).doesNotContain(fx.foreignDocument.toString())
                    .doesNotContain(fx.foreignShipment.toString());
        }
    }

    @Test
    void partnerSeesOnlyItsOwnDocumentsAndGetsNotFoundForOthers() throws Exception {
        UUID branch = insertBranch();
        UUID ownPartner = UUID.randomUUID();
        UUID otherPartner = UUID.randomUUID();
        UUID own = insertDocument(insertRefOrder(ownPartner, branch, "USD"), ownPartner, branch, "SUBMITTED",
                UUID.randomUUID(), UUID.randomUUID());
        UUID foreign = insertDocument(insertRefOrder(otherPartner, branch, "USD"), otherPartner, branch, "SUBMITTED",
                UUID.randomUUID(), UUID.randomUUID());
        String token = register(partner(sub(), Set.of("document:read", "document:download"), ownPartner));

        mvc.perform(get(API + "/documents").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.items[*].id", org.hamcrest.Matchers.hasItem(own.toString())))
                .andExpect(jsonPath("$.items[*].id", org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasItem(
                        foreign.toString()))));
        mvc.perform(get(API + "/documents/{id}", foreign).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(get(API + "/documents/{id}/history", foreign).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    /** Dữ liệu một ca: một chi nhánh trong phạm vi, một chi nhánh ngoài phạm vi, một chứng từ đúng trạng thái. */
    private final class Fixture {
        final UUID branch = insertBranch();
        final UUID otherBranch = insertBranch();
        final UUID partnerId = UUID.randomUUID();
        final UUID order = insertRefOrder(partnerId, branch, "USD");
        final UUID foreignOrder = insertRefOrder(partnerId, otherBranch, "USD");
        final UUID creator = UUID.randomUUID();
        final UUID doc;
        final UUID file;
        final UUID foreignDocument;
        /** Đơn của đối tác khác trong cùng chi nhánh: ngoài phạm vi của tài khoản đối tác. */
        final UUID otherPartnersOrder = insertRefOrder(UUID.randomUUID(), branch, "USD");
        final UUID shipment = riskyShipment(order, branch);
        final UUID foreignShipment = riskyShipment(foreignOrder, otherBranch);
        final UUID container = insertContainer(shipment, "MSCU0000001", null, null);
        final UUID foreignContainer = insertContainer(foreignShipment, "MSCU0000002", null, null);

        /** Lô SEA đã đến cảng và quá ngày miễn phí. */
        private UUID riskyShipment(UUID orderId, UUID branchId) {
            UUID id = insertShipment(orderId, partnerId, branchId, "ARRIVED");
            jdbc.update("UPDATE shipment SET ata = now() - interval '9 days', demurrage_free_days = 1 WHERE id = ?",
                    id);
            return id;
        }

        Fixture(String operationId) {
            switch (operationId) {
                case "approveDocument", "rejectDocument" -> {
                    doc = insertDocument(order, partnerId, branch, "SUBMITTED", creator, UUID.randomUUID());
                    file = insertFile(doc, 1, "CLEAN", creator);
                }
                case "uploadPartnerDocumentFile", "submitPartnerDocument" -> {
                    doc = insertDocument(order, partnerId, branch, "DRAFT", creator, null);
                    jdbc.update("UPDATE document SET source = 'PARTNER' WHERE id = ?", doc);
                    file = insertFile(doc, 1, "CLEAN", creator);
                }
                case "submitDocument", "getDocumentFileDownloadUrl" -> {
                    doc = insertDocument(order, partnerId, branch, "DRAFT", creator, null);
                    file = insertFile(doc, 1, "CLEAN", creator);
                }
                default -> {
                    doc = insertDocument(order, partnerId, branch, "DRAFT", creator, null);
                    file = insertFile(doc, 1, "CLEAN", creator);
                }
            }
            foreignDocument = insertDocument(foreignOrder, partnerId, otherBranch, "DRAFT", creator, null);
        }
    }

    /** Người thực hiện của ca: đúng quyền và trong phạm vi, thiếu quyền, hoặc ngoài phạm vi, tùy kỳ vọng. */
    private AccessContext actorFor(MatrixCase matrixCase, Fixture fx) {
        Operation op = matrixCase.operation();
        String permission = op.requiredPermission();
        String sub = sub();
        if (MATRIX.rolesGranting(permission).stream().allMatch(r -> MATRIX.role(r).realm().equals("PARTNER"))) {
            // Quyền chỉ dành cho đối tác: người thực hiện là tài khoản đối tác, ngoài phạm vi nghĩa là đối tác khác.
            return switch (matrixCase.expected()) {
                case FORBIDDEN -> build(internalRoleWithout(permission), sub, fx.branch, fx.partnerId,
                        UUID.randomUUID());
                case NOT_FOUND -> build("DOI_TAC", sub, fx.branch, UUID.randomUUID(), UUID.randomUUID());
                default -> build("DOI_TAC", sub, fx.branch, fx.partnerId, UUID.randomUUID());
            };
        }
        return switch (matrixCase.expected()) {
            case FORBIDDEN -> build(internalRoleWithout(permission), sub, fx.branch, fx.partnerId, UUID.randomUUID());
            case NOT_FOUND -> build(internalRoleWith(permission), sub, fx.otherBranch, fx.partnerId, UUID.randomUUID());
            case SELF_APPROVAL_FORBIDDEN -> build(internalRoleWith(permission), sub, fx.branch, fx.partnerId, fx.creator);
            default -> build(internalRoleWith(permission), sub, fx.branch, fx.partnerId, UUID.randomUUID());
        };
    }

    private AccessContext build(String role, String sub, UUID branch, UUID partnerId, UUID userId) {
        PermissionMatrix.Role r = MATRIX.role(role);
        Set<String> permissions = new HashSet<>(MATRIX.permissionsOf(role));
        permissions.addAll(MATRIX.implicitPermissions());
        if (Realm.valueOf(r.realm()) == Realm.PARTNER) {
            return new AccessContext(userId, sub, Realm.PARTNER, permissions, Set.of(), Set.of(partnerId), Set.of(),
                    Map.of());
        }
        return new AccessContext(userId, sub, Realm.INTERNAL, permissions, Set.of(branch), Set.of(), Set.of(),
                Map.of());
    }

    private String internalRoleWith(String permission) {
        return MATRIX.rolesGranting(permission).stream()
                .filter(code -> MATRIX.role(code).realm().equals("INTERNAL"))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Không có role nội bộ nào có " + permission));
    }

    private String internalRoleWithout(String permission) {
        return MATRIX.roles().stream()
                .filter(r -> r.realm().equals("INTERNAL") && !MATRIX.permissionsOf(r.code()).contains(permission))
                .map(PermissionMatrix.Role::code)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Mọi role nội bộ đều có " + permission));
    }

    private RequestBuilder request(Operation op, AuthorizationMatrixSupport.Expected expected, Fixture fx, String token)
            throws Exception {
        // Với NOT_FOUND, actor thuộc chi nhánh khác nên chính chứng từ này nằm ngoài phạm vi.
        UUID id = op.path().startsWith("/shipments") ? fx.shipment : fx.doc;
        String path = op.path().replace("{id}", id.toString()).replace("{fileId}", fx.file.toString())
                .replace("{containerId}", fx.container.toString());
        String url = API + path;
        String bearer = "Bearer " + token;
        return switch (op.operationId()) {
            case "createDocument" -> post(url).header("Authorization", bearer)
                    .header("Idempotency-Key", UUID.randomUUID().toString())
                    .contentType("application/json").content(body(Map.of(
                            "type", "COMMERCIAL_INVOICE",
                            "orderId", expected == AuthorizationMatrixSupport.Expected.FILTERED
                                    ? fx.foreignOrder.toString() : fx.order.toString())));
            case "createPartnerDocument" -> post(url).header("Authorization", bearer)
                    .header("Idempotency-Key", UUID.randomUUID().toString())
                    .contentType("application/json").content(body(Map.of(
                            "type", "COMMERCIAL_INVOICE",
                            "orderId", expected == AuthorizationMatrixSupport.Expected.FILTERED
                                    ? fx.otherPartnersOrder.toString() : fx.order.toString())));
            case "setShipmentFreeTime" -> put(url).header("Authorization", bearer)
                    .header("If-Match", "\"0\"").contentType("application/json")
                    .content("{\"demurrageFreeDays\":5}");
            case "setContainerMilestones" -> put(url).header("Authorization", bearer)
                    .contentType("application/json").content("{}");
            case "updateDocument" -> patch(url).header("Authorization", bearer)
                    .header("If-Match", "\"0\"").contentType("application/json")
                    .content(body(Map.of("type", "PACKING_LIST", "orderId", fx.order.toString())));
            case "rejectDocument" -> post(url).header("Authorization", bearer)
                    .header("If-Match", "\"0\"").header("Idempotency-Key", UUID.randomUUID().toString())
                    .contentType("application/json").content(body(Map.of("reason", "thiếu chữ ký")));
            case "uploadDocumentFile", "uploadPartnerDocumentFile" -> multipart(url)
                    .file(new MockMultipartFile("file", "hoa-don.pdf", "application/pdf",
                            "%PDF-1.4\n%%EOF\n".getBytes(StandardCharsets.US_ASCII)))
                    .header("Authorization", bearer);
            default -> plain(op, url, bearer);
        };
    }

    /** Thao tác không có thân: GET, và POST submit, approve, các thao tác đổi trạng thái khác. */
    private MockHttpServletRequestBuilder plain(Operation op, String url, String bearer) {
        MockHttpServletRequestBuilder builder = switch (op.method()) {
            case "GET" -> get(url);
            case "PATCH" -> patch(url);
            default -> post(url);
        };
        builder.header("Authorization", bearer);
        if (!op.method().equals("GET")) {
            builder.header("Idempotency-Key", UUID.randomUUID().toString());
        }
        if (op.operationId().equals("submitDocument") || op.operationId().equals("submitPartnerDocument")
                || op.operationId().equals("approveDocument")) {
            builder.header("If-Match", "\"0\"");
        }
        return builder;
    }

    private String body(Map<String, String> fields) {
        try {
            return JSON.writeValueAsString(fields);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
