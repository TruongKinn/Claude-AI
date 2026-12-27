package vn.xnk.finance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.AuthorizationMatrixSupport;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Expected;
import vn.xnk.common.authz.AuthorizationMatrixSupport.MatrixCase;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Operation;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Sinh ca từ {@code finance-service.yaml} và ma trận quyền (permissions.md mục 6): mỗi thao tác được kiểm với đủ
 * quyền trong phạm vi (thành công), thiếu quyền (403), ngoài phạm vi theo id (404) và ngoài phạm vi khi liệt kê (bị
 * lọc). Mỗi ca dựng dữ liệu riêng nên không phụ thuộc thứ tự chạy.
 */
class FinanceAuthorizationMatrixIT extends FinanceIntegrationTest {

    static final Path CONTRACT = Path.of("../../specs/001-xnk-trade-management/contracts/openapi/finance-service.yaml");
    static final PermissionMatrix MATRIX = PermissionMatrix.load();
    private static final ObjectMapper JSON = new ObjectMapper();

    static List<MatrixCase> cases() throws IOException {
        List<Operation> ops = AuthorizationMatrixSupport.readOperations(CONTRACT);
        return AuthorizationMatrixSupport.generate(ops, MATRIX);
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void enforcesThePermissionMatrix(MatrixCase matrixCase) throws Exception {
        Operation op = matrixCase.operation();
        Expected expected = matrixCase.expected();
        Fixture fx = new Fixture();

        MvcResult result = mvc.perform(request(op, expected, fx, register(actorFor(matrixCase, fx))))
                .andReturn();
        int status = result.getResponse().getStatus();

        // Ghi không lọc theo danh sách: ngoài phạm vi với POST nghĩa là tham chiếu không thuộc phạm vi, trả 404.
        Expected effective = expected == Expected.FILTERED && !op.method().equals("GET") ? Expected.NOT_FOUND : expected;
        assertThat(effective.matches(status))
                .as("%s %s (%s): kỳ vọng %s nhưng nhận %d, thân: %s", op.method(), op.path(), matrixCase.label(),
                        effective, status, result.getResponse().getContentAsString())
                .isTrue();
        if (expected == Expected.FILTERED) {
            assertThat(result.getResponse().getContentAsString()).doesNotContain(fx.partner.toString());
        }
    }

    /** Dữ liệu một ca: chi nhánh trong phạm vi và ngoài phạm vi, đối tác, khoản công nợ, đơn và biểu thuế. */
    private final class Fixture {
        final UUID branchIn = UUID.randomUUID();
        final UUID branchOut = UUID.randomUUID();
        final UUID partner = UUID.randomUUID();
        final LocalDate today = LocalDate.now(BusinessDates.ZONE);
        final String hs = "HS" + suffix();
        final UUID item;
        final UUID order;
        final UUID importOrder;
        final UUID cost = UUID.randomUUID();

        Fixture() {
            insertExchangeRate("USD", today, "25000", false);
            item = insertAccountItem("AR", partner, branchIn, null, "USD", "100.00", "100.00", today, null, "OPEN");
            order = insertRefOrder("DH-" + suffix(), partner, branchIn, "USD", "EXPORT");
            importOrder = insertRefOrder("DH-" + suffix(), partner, branchIn, "USD", "IMPORT");
            jdbc.update("INSERT INTO order_cost (id, order_id, cost_type, currency, amount, base_amount, cost_date) "
                    + "VALUES (?, ?, 'PORT', 'VND', ?, ?, ?)", cost, order, encrypted("1000", 4), encrypted("1000", 4),
                    today);
            insertRefTaxRate(hs, "IMPORT_DUTY", "0.10", LocalDate.of(2000, 1, 1), null);
            insertRefTaxRate(hs, "VAT", "0.10", LocalDate.of(2000, 1, 1), null);
        }
    }

    /** Người thực hiện của ca: đủ quyền trong phạm vi, thiếu quyền, hoặc ngoài phạm vi, tùy kỳ vọng. */
    private AccessContext actorFor(MatrixCase matrixCase, Fixture fx) {
        String permission = matrixCase.operation().requiredPermission();
        return switch (matrixCase.expected()) {
            case FORBIDDEN -> build(internalRoleWithout(permission), sub(), fx.branchIn);
            case NOT_FOUND, FILTERED -> build(internalRoleWith(permission), sub(), fx.branchOut);
            default -> build(internalRoleWith(permission), sub(), fx.branchIn);
        };
    }

    private AccessContext build(String role, String sub, UUID branch) {
        Set<String> permissions = new HashSet<>(MATRIX.permissionsOf(role));
        permissions.addAll(MATRIX.implicitPermissions());
        return new AccessContext(UUID.randomUUID(), sub, Realm.INTERNAL, permissions, Set.of(branch), Set.of(),
                Set.of(), Map.of());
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

    private RequestBuilder request(Operation op, Expected expected, Fixture fx, String token) throws Exception {
        String bearer = "Bearer " + token;
        String key = UUID.randomUUID().toString();
        String today = fx.today.toString();
        return switch (op.operationId()) {
            case "listExchangeRates" -> get(API + "/exchange-rates").header("Authorization", bearer);
            case "setManualExchangeRate" -> json(put(API + "/exchange-rates"), bearer, key, Map.of(
                    "currency", "USD", "rateDate", today, "rateToBase", "25000.00000000"));
            case "lookupExchangeRate" -> get(API + "/exchange-rates/lookup")
                    .param("currency", "USD").param("date", today).header("Authorization", bearer);
            case "importExchangeRatesCsv" -> multipart(API + "/exchange-rates/imports")
                    .file(csv("rate_date,currency,rate_to_base\n" + today + ",USD,25000.00000000\n"))
                    .header("Authorization", bearer).header("Idempotency-Key", key);
            case "listAccountItems" -> get(API + "/account-items").header("Authorization", bearer);
            case "getAccountItem" -> get(API + "/account-items/" + fx.item).header("Authorization", bearer);
            case "getAccountSummary" -> get(API + "/account-items/summary").param("kind", "AR")
                    .header("Authorization", bearer);
            case "getAccountAging" -> get(API + "/account-items/aging").header("Authorization", bearer);
            case "setAccountItemDueDate" -> json(put(API + "/account-items/" + fx.item + "/due-date"), bearer, key,
                    Map.of("dueDate", today, "reason", "Theo phụ lục hợp đồng"));
            case "getReceivablesDue" -> get(API + "/dashboards/receivables-due").header("Authorization", bearer);
            case "listOrderCosts" -> get(API + "/orders/" + fx.order + "/costs").header("Authorization", bearer);
            case "createOrderCost" -> json(post(API + "/orders/" + fx.order + "/costs"), bearer, key, Map.of(
                    "costType", "FREIGHT", "currency", "USD", "amount", "10.00", "costDate", today));
            case "voidOrderCost" -> json(post(API + "/orders/" + fx.order + "/costs/" + fx.cost + "/void"), bearer, key,
                    Map.of("reason", "Nhập nhầm"));
            case "getOrderLandedCost" -> get(API + "/orders/" + fx.importOrder + "/landed-cost")
                    .header("Authorization", bearer);
            case "getOrderProfit" -> get(API + "/orders/" + fx.order + "/profit").header("Authorization", bearer);
            case "listOrderProfits" -> get(API + "/order-profits").header("Authorization", bearer);
            case "listPayments" -> get(API + "/payments").header("Authorization", bearer);
            case "recordPayment" -> json(post(API + "/payments"), bearer, key, Map.of(
                    "direction", "IN", "partnerId", fx.partner.toString(), "branchId", fx.branchIn.toString(),
                    "currency", "USD", "amount", "1.00", "paidAt", Instant.now().toString(),
                    "allocations", List.of(Map.of("accountItemId", fx.item.toString(), "amount", "1.00"))));
            case "uploadReconciliationFile" -> multipart(API + "/reconciliation-files")
                    .file(csv("order_no,amount,currency,paid_at\n"))
                    .header("Authorization", bearer).header("Idempotency-Key", key);
            case "listReconciliationFiles" -> get(API + "/reconciliation-files").header("Authorization", bearer);
            case "previewTax" -> json(post(API + "/tax-calculations/preview"), bearer, key, Map.of(
                    "calcDate", today, "currency", "USD",
                    "lines", List.of(Map.of("hsCode", fx.hs, "amount", "100.00"))));
            case "listOrderTaxCalculations" -> get(API + "/orders/" + fx.order + "/tax-calculations")
                    .header("Authorization", bearer);
            case "listRevaluations" -> get(API + "/revaluations").header("Authorization", bearer);
            case "runRevaluation" -> post(API + "/revaluations").header("Authorization", bearer)
                    .header("Idempotency-Key", key);
            case "listJobs" -> get(API + "/jobs").header("Authorization", bearer);
            case "summary" -> get(API + "/jobs/ar-ap-revaluation/summary").header("Authorization", bearer);
            case "listRuns" -> get(API + "/jobs/ar-ap-revaluation/runs").header("Authorization", bearer);
            // Chạy ngay: nếu job đang chạy thì 409 (đúng với hợp đồng); test không đổi lịch thật.
            case "runNow" -> post(API + "/jobs/ar-ap-revaluation/runs").header("Authorization", bearer);
            case "schedule" -> get(API + "/jobs/ar-ap-revaluation/schedule").header("Authorization", bearer);
            // Ghi đúng lịch mặc định của code nên không đổi gì; kiểm quyền là chính.
            case "updateSchedule" -> json(put(API + "/jobs/ar-ap-revaluation/schedule"), bearer, key, Map.of(
                    "cron", "0 0 1 * * *", "timeZone", "Asia/Ho_Chi_Minh", "enabled", true));
            case "scheduleHistory" -> get(API + "/jobs/ar-ap-revaluation/schedule/history")
                    .header("Authorization", bearer);
            default -> throw new IllegalStateException("Chưa dựng yêu cầu cho thao tác " + op.operationId());
        };
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder builder, String bearer, String key,
            Map<String, Object> body) throws Exception {
        return builder.header("Authorization", bearer).header("Idempotency-Key", key)
                .contentType("application/json").content(JSON.writeValueAsString(body));
    }

    private static MockMultipartFile csv(String content) {
        return new MockMultipartFile("file", "tep.csv", "text/csv", content.getBytes(StandardCharsets.UTF_8));
    }
}
