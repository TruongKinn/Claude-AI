package vn.xnk.master;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.DynamicTest.dynamicTest;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.xnk.common.authz.AuthorizationMatrixSupport;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Expected;
import vn.xnk.common.authz.AuthorizationMatrixSupport.MatrixCase;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Operation;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.master.support.DeferredContractOperations;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * Ma trận phân quyền của master-service (permissions.md mục 6): sinh ca từ {@code x-required-permission},
 * {@code x-scope} của hợp đồng và kiểm từng ca qua HTTP thật. Mỗi ca có dữ liệu riêng: chi nhánh, đối tác và sản
 * phẩm trong phạm vi, chi nhánh, đối tác ngoài phạm vi, và người dùng mục tiêu.
 */
class MasterAuthorizationMatrixIT extends MasterIntegrationTest {

    private static final Path CONTRACT = Path.of(
            "../../specs/001-xnk-trade-management/contracts/openapi/master-service.yaml");
    private static final String API = "/api/master/v1";
    private static final String SERVICE_ACCOUNT = "service-account";
    private static final String TRADE_SERVICE = "trade-service";

    private PermissionMatrix matrix;

    /** Dữ liệu một ca: phần trong phạm vi của người dùng đầy đủ quyền, phần ngoài phạm vi để kiểm 404 và lọc. */
    private record Fixtures(
            UUID branchIn, String branchInCode, UUID branchOut,
            UUID partnerIn, String partnerInCode, UUID partnerOut,
            UUID productId, String productSku, String hsCode,
            TestUser target) {
    }

    @BeforeEach
    void setUp() {
        stubKeycloakCreate();
        matrix = PermissionMatrix.load();
    }

    @TestFactory
    Stream<DynamicTest> everyContractOperationHonoursItsPermission() throws IOException {
        List<Operation> operations = AuthorizationMatrixSupport.readOperations(CONTRACT).stream()
                .filter(op -> !DeferredContractOperations.OPERATION_IDS.contains(op.operationId()))
                .toList();
        for (Operation op : operations) {
            if (op.requiredPermission() != null && !SERVICE_ACCOUNT.equals(op.requiredPermission())) {
                assertThat(matrix.permissions().stream().map(p -> p.code()))
                        .as("quyền %s của %s phải có trong permission-matrix.yaml", op.requiredPermission(),
                                op.operationId())
                        .contains(op.requiredPermission());
            }
        }
        return AuthorizationMatrixSupport.generate(operations, matrix).stream()
                .map(c -> dynamicTest(c.operation().operationId() + " - " + c.label(), () -> check(c)));
    }

    private void check(MatrixCase c) throws Exception {
        Fixtures f = newFixtures();
        String token = tokenFor(c, f);
        MvcResult result = mvc.perform(request(c, f, token)).andReturn();
        int status = result.getResponse().getStatus();
        String body = result.getResponse().getContentAsString();
        assertThat(c.expected().matches(status))
                .as("%s (%s): kỳ vọng %s, nhận %d, nội dung %s", c.operation().operationId(), c.label(),
                        c.expected(), status, body)
                .isTrue();
        if (c.expected() == Expected.FILTERED) {
            assertThat(body).as("danh sách không được chứa mục ngoài phạm vi")
                    .doesNotContain(f.partnerOut().toString())
                    .doesNotContain(f.branchOut().toString());
        }
    }

    private String tokenFor(MatrixCase c, Fixtures f) {
        Operation op = c.operation();
        boolean serviceOnly = SERVICE_ACCOUNT.equals(op.requiredPermission());
        if (serviceOnly && c.expected() == Expected.SUCCESS) {
            return TOKENS.service(TRADE_SERVICE);
        }
        if (serviceOnly || c.expected() == Expected.FORBIDDEN) {
            return internalToken(insertUserWithPermissions().sub());
        }
        return internalToken(inScopeUser(f, op.requiredPermission()).sub());
    }

    /** Người dùng có đúng quyền cần thiết và phạm vi gồm chi nhánh, đối tác và đồng tiền trong phạm vi. */
    private TestUser inScopeUser(Fixtures f, String permission) {
        TestUser user = insertUserWithPermissions(permission);
        addScope(user, "BRANCH", f.branchIn().toString());
        addScope(user, "PARTNER", f.partnerIn().toString());
        addScope(user, "CURRENCY", "USD");
        return user;
    }

    private MockHttpServletRequestBuilder request(MatrixCase c, Fixtures f, String token) {
        Operation op = c.operation();
        MockHttpServletRequestBuilder builder = switch (op.operationId()) {
            case "listUsers" -> get(API + "/users");
            case "createUser" -> withJson(post(API + "/users").header("Idempotency-Key", newKey()),
                    "{\"realm\":\"INTERNAL\",\"email\":\"nv-" + suffix()
                            + "@xnk.example\",\"fullName\":\"Nhân viên thử\"}");
            case "getUser" -> get(API + "/users/" + f.target().id());
            case "updateUser" -> withJson(patch(API + "/users/" + f.target().id())
                    .header("If-Match", etagOf("user_account", f.target().id())),
                    "{\"fullName\":\"Tên mới\"}");
            case "setUserRoles" -> withJson(put(API + "/users/" + f.target().id() + "/roles"),
                    "{\"roles\":[\"NV_KINH_DOANH\"]}");
            case "setUserScopes" -> withJson(put(API + "/users/" + f.target().id() + "/scopes"),
                    "{\"branchIds\":[],\"partnerIds\":[],\"currencies\":[\"USD\"]}");
            case "listRoles" -> get(API + "/roles");
            case "listPermissions" -> get(API + "/permissions");
            case "listBranches" -> get(API + "/branches");
            case "createBranch" -> withJson(post(API + "/branches").header("Idempotency-Key", newKey()),
                    "{\"code\":\"BN-" + suffix() + "\",\"name\":\"Chi nhánh thử\","
                            + "\"timezone\":\"Asia/Ho_Chi_Minh\"}");
            case "updateBranch" -> withJson(patch(API + "/branches/" + f.branchIn())
                    .header("If-Match", etagOf("branch", f.branchIn())),
                    "{\"code\":\"" + f.branchInCode() + "\",\"name\":\"Đổi tên\","
                            + "\"timezone\":\"Asia/Ho_Chi_Minh\"}");
            case "listPartners" -> get(API + "/partners");
            case "createPartner" -> withJson(post(API + "/partners").header("Idempotency-Key", newKey()),
                    "{\"code\":\"PN-" + suffix() + "\",\"name\":\"Đối tác thử\",\"country\":\"VN\","
                            + "\"type\":\"SUPPLIER\",\"defaultCurrency\":\"USD\"}");
            case "getPartner" -> get(API + "/partners/"
                    + (c.expected() == Expected.NOT_FOUND ? f.partnerOut() : f.partnerIn()));
            case "updatePartner" -> withJson(patch(API + "/partners/" + f.partnerIn())
                    .header("If-Match", etagOf("partner", f.partnerIn())),
                    "{\"code\":\"" + f.partnerInCode() + "\",\"name\":\"Đổi tên\",\"country\":\"VN\","
                            + "\"type\":\"SUPPLIER\",\"defaultCurrency\":\"USD\"}");
            case "anonymizePartnerPersonalData" -> post(API + "/partners/"
                    + (c.expected() == Expected.NOT_FOUND ? f.partnerOut() : f.partnerIn()) + "/anonymize")
                    .header("Idempotency-Key", newKey());
            case "listProducts" -> get(API + "/products");
            case "createProduct" -> withJson(post(API + "/products").header("Idempotency-Key", newKey()),
                    "{\"sku\":\"SKU-" + suffix() + "\",\"name\":\"Sản phẩm thử\",\"unit\":\"KG\","
                            + "\"hsCode\":\"" + f.hsCode() + "\"}");
            case "updateProduct" -> withJson(patch(API + "/products/" + f.productId())
                    .header("If-Match", etagOf("product", f.productId())),
                    "{\"sku\":\"" + f.productSku() + "\",\"name\":\"Đổi tên\",\"unit\":\"KG\","
                            + "\"hsCode\":\"" + f.hsCode() + "\"}");
            case "listHsCodes" -> get(API + "/hs-codes");
            case "listCurrencies" -> get(API + "/currencies");
            case "listApprovalThresholds" -> get(API + "/approval-thresholds");
            case "setApprovalThreshold" -> withJson(put(API + "/approval-thresholds"),
                    "{\"currency\":\"USD\",\"amount\":\"100000.0000\",\"effectiveFrom\":\"2030-01-01\"}");
            case "listTaxRates" -> get(API + "/tax-rates");
            case "createTaxRate" -> withJson(post(API + "/tax-rates").header("Idempotency-Key", newKey()),
                    "{\"hsCode\":\"" + f.hsCode() + "\",\"taxType\":\"IMPORT_DUTY\",\"rate\":\"0.05\","
                            + "\"effectiveFrom\":\"2030-01-01\"}");
            case "lookupTaxRate" -> get(API + "/tax-rates/lookup")
                    .queryParam("hsCode", f.hsCode())
                    .queryParam("taxType", "IMPORT_DUTY")
                    .queryParam("date", "2025-06-01");
            case "getAccessContext" -> get("/internal/users/" + f.target().sub() + "/access-context")
                    .queryParam("realm", "INTERNAL");
            case "listApprovalThresholdsForServices" -> get("/internal/approval-thresholds");
            case "getWorkflowPartner" -> get("/internal/workflow-refs/partners/" + f.partnerIn());
            case "listWorkflowBranches" -> get("/internal/workflow-refs/branches");
            default -> throw new IllegalStateException("Chưa dựng yêu cầu cho thao tác " + op.operationId());
        };
        return builder.header("Authorization", "Bearer " + token);
    }

    private Fixtures newFixtures() {
        String s = suffix();
        UUID branchIn = insertBranch("BI-" + s);
        UUID branchOut = insertBranch("BO-" + s);
        String partnerInCode = "PI-" + s;
        UUID partnerIn = insertPartner(partnerInCode, "USD");
        UUID partnerOut = insertPartner("PO-" + s, "JPY");
        String hsCode = insertHsCode("HS" + s);
        // Biểu thuế đóng khoảng 2020-2029 để ca lookup (2025-06-01) có kết quả; ca tạo biểu thuế mở từ 2030 nên không chồng lấn.
        jdbc.update("INSERT INTO tax_rate (id, hs_code, tax_type, rate, effective_from, effective_to) "
                + "VALUES (?, ?, 'IMPORT_DUTY', 0.100000, DATE '2020-01-01', DATE '2029-12-31')", UUID.randomUUID(), hsCode);
        String productSku = "SKU-" + s;
        UUID productId = insertProduct(productSku, hsCode);
        TestUser target = insertUser("NV_KINH_DOANH", "INTERNAL", null);
        return new Fixtures(branchIn, "BI-" + s, branchOut, partnerIn, partnerInCode, partnerOut, productId,
                productSku, hsCode, target);
    }

    private String etagOf(String table, UUID id) {
        return "\"" + versionOf(table, id) + "\"";
    }

    private static MockHttpServletRequestBuilder withJson(MockHttpServletRequestBuilder builder, String body) {
        return builder.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static String newKey() {
        return UUID.randomUUID().toString();
    }
}
