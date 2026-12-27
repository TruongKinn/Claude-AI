package vn.xnk.trade;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.mock.web.MockHttpServletResponse;
import vn.xnk.common.authz.AuthorizationMatrixSupport;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Expected;
import vn.xnk.common.authz.AuthorizationMatrixSupport.MatrixCase;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Operation;
import vn.xnk.common.security.AccessContext;
import vn.xnk.trade.lc.LcDeadlineReminderJob;
import vn.xnk.trade.support.TradeIntegrationTest;

/**
 * Ma trận phân quyền (permissions.md mục 6) sinh từ {@code trade-service.yaml}: với mỗi thao tác có
 * {@code x-required-permission}, kiểm ca được phép (2xx), thiếu quyền (403), ngoài phạm vi theo id (404) và
 * ngoài phạm vi khi lọc danh sách hoặc tạo (bị lọc hoặc 422/404). order-imports thuộc US7 nên bị loại.
 */
class TradeAuthorizationMatrixIT extends TradeIntegrationTest {

    private UUID branchA;
    private UUID branchB;
    private UUID partner;
    private UUID product;

    @BeforeEach
    void fixtures() {
        branchA = insertBranch();
        branchB = insertBranch();
        partner = insertPartner();
        product = insertProduct();
    }

    @Test
    void everyGeneratedCaseHasItsExpectedOutcome() throws Exception {
        List<Operation> ops = AuthorizationMatrixSupport.readOperations(TradeContractConformanceIT.SPEC).stream()
                .filter(o -> !o.path().startsWith("/order-imports"))
                .toList();
        List<MatrixCase> cases = AuthorizationMatrixSupport.generate(ops, MATRIX);
        assertThat(cases).hasSizeGreaterThan(30);

        List<String> failures = new ArrayList<>();
        for (MatrixCase c : cases) {
            String problem = check(c);
            if (problem != null) {
                failures.add(c.operation().operationId() + " [" + c.label() + "]: " + problem);
            }
        }
        assertThat(failures).isEmpty();
    }

    private String check(MatrixCase c) throws Exception {
        Operation op = c.operation();
        if (c.expected() == Expected.FORBIDDEN) {
            String token = register(internalWithout(op.requiredPermission()));
            var r = send(op, token, null, bodyFor(op, UUID.randomUUID()), "\"0\"");
            return expectStatus(r, 403, "ACCESS_DENIED");
        }
        if (c.expected() == Expected.SUCCESS) {
            Arranged a = arrange(op);
            var r = send(op, a.token(), a.id(), a.body(), a.ifMatch());
            return r.getStatus() / 100 == 2 ? null : describe(r);
        }
        if (c.expected() == Expected.NOT_FOUND) {
            String token = tokenFor(op);
            String foreign = foreignId(op).toString();
            var r = send(op, token, foreign, bodyFor(op, UUID.randomUUID()), "\"0\"");
            return expectStatus(r, 404, "NOT_FOUND");
        }
        if (c.expected() == Expected.FILTERED) {
            return checkFiltered(op);
        }
        return null;
    }

    /** Ca bị lọc theo phạm vi: danh sách không chứa mục ngoài phạm vi; tạo mới ngoài phạm vi bị từ chối. */
    private String checkFiltered(Operation op) throws Exception {
        String token = register(internalWith(op.requiredPermission(), Set.of(branchA), Set.of("USD")));
        switch (op.operationId()) {
            case "listContracts" -> {
                UUID foreign = insertContract(partner, branchB, "USD", "DRAFT", null);
                var r = send(op, token, null, null, null);
                if (r.getStatus() != 200) {
                    return describe(r);
                }
                return r.getContentAsString().contains(foreign.toString()) ? "thấy hợp đồng ngoài phạm vi" : null;
            }
            case "listOrders" -> {
                UUID foreignContract = insertContract(partner, branchB, "USD", "APPROVED", null);
                UUID foreign = insertOrder(foreignContract, partner, branchB, "USD", "DRAFT", null);
                var r = send(op, token, null, null, null);
                if (r.getStatus() != 200) {
                    return describe(r);
                }
                return r.getContentAsString().contains(foreign.toString()) ? "thấy đơn ngoài phạm vi" : null;
            }
            case "getOrdersByStatus" -> {
                var before = send(op, token, null, null, null);
                UUID foreignContract = insertContract(partner, branchB, "USD", "APPROVED", null);
                insertOrder(foreignContract, partner, branchB, "USD", "DRAFT", null);
                var after = send(op, token, null, null, null);
                if (before.getStatus() != 200 || after.getStatus() != 200) {
                    return describe(after);
                }
                return JSON.readTree(before.getContentAsString()).path("total").asLong()
                        == JSON.readTree(after.getContentAsString()).path("total").asLong()
                        ? null : "đếm cả đơn ngoài phạm vi";
            }
            case "listLettersOfCredit" -> {
                UUID foreign = insertLc(insertContract(partner, branchB, "USD", "APPROVED", null), null, "DRAFT",
                        today().plusDays(30), today().plusDays(60), null);
                var r = send(op, token, null, null, null);
                if (r.getStatus() != 200) {
                    return describe(r);
                }
                return r.getContentAsString().contains(foreign.toString()) ? "thấy L/C ngoài phạm vi" : null;
            }
            case "createLetterOfCredit" -> {
                UUID eurContract = insertContract(partner, branchA, "EUR", "APPROVED", null);
                var r = send(op, token, null, lcBody(eurContract), null);
                return expectStatus(r, 404, "NOT_FOUND");
            }
            case "createContract" -> {
                var r = send(op, token, null, contractBody(partner, branchA, "EUR", "1000"), null);
                return expectStatus(r, 422, "SCOPE_CURRENCY_DENIED");
            }
            case "createOrder" -> {
                UUID eurContract = insertContract(partner, branchA, "EUR", "APPROVED", null);
                var r = send(op, token, null, orderBody(eurContract, product), null);
                return expectStatus(r, 404, "NOT_FOUND");
            }
            default -> {
                return "không có ca lọc cho " + op.operationId();
            }
        }
    }

    private Arranged arrange(Operation op) {
        String token = tokenFor(op);
        UUID submitter = UUID.randomUUID();
        return switch (op.operationId()) {
            case "listContracts", "listOrders", "listLettersOfCredit", "getOrdersByStatus" -> new Arranged(token, null, null, null);
            case "createContract" -> new Arranged(token, null, contractBody(partner, branchA, "USD", "1000"), null);
            case "getContract" -> new Arranged(token, draftContract().toString(), null, null);
            case "updateContract" -> {
                UUID id = draftContract();
                yield new Arranged(token, id.toString(), contractBody(partner, branchA, "USD", "900"),
                        etag(versionOf("contract", id)));
            }
            case "submitContract", "cancelContract" -> {
                UUID id = draftContract();
                yield new Arranged(token, id.toString(), null, etag(versionOf("contract", id)));
            }
            case "approveContract", "rejectContract" -> {
                UUID id = insertContract(partner, branchA, "USD", "PENDING_APPROVAL", submitter);
                insertPendingApproval(id, null);
                String body = "rejectContract".equals(op.operationId()) ? json("reason", "Thiếu chữ ký") : null;
                yield new Arranged(token, id.toString(), body, etag(versionOf("contract", id)));
            }
            case "createOrder" -> new Arranged(token, null,
                    orderBody(insertContract(partner, branchA, "USD", "APPROVED", null), product), null);
            case "getOrder" -> new Arranged(token, draftOrder().toString(), null, null);
            case "updateOrder" -> {
                UUID contract = insertContract(partner, branchA, "USD", "APPROVED", null);
                UUID id = insertOrder(contract, partner, branchA, "USD", "DRAFT", null);
                yield new Arranged(token, id.toString(), orderBody(contract, product),
                        etag(versionOf("trade_order", id)));
            }
            case "submitOrder", "cancelOrder" -> {
                UUID id = draftOrder();
                String body = "cancelOrder".equals(op.operationId()) ? json("reason", "Khách hủy") : null;
                yield new Arranged(token, id.toString(), body, etag(versionOf("trade_order", id)));
            }
            case "approveOrder", "rejectOrder" -> {
                UUID contract = insertContract(partner, branchA, "USD", "APPROVED", null);
                UUID id = insertOrder(contract, partner, branchA, "USD", "SUBMITTED", submitter);
                String body = "rejectOrder".equals(op.operationId()) ? json("reason", "Sai giá") : null;
                yield new Arranged(token, id.toString(), body, etag(versionOf("trade_order", id)));
            }
            case "confirmOrderByPartner" -> {
                UUID contract = insertContract(partner, branchA, "USD", "APPROVED", null);
                UUID id = insertOrder(contract, partner, branchA, "USD", "APPROVED", submitter);
                yield new Arranged(token, id.toString(), json("decision", "CONFIRMED"), null);
            }
            case "createLetterOfCredit" -> new Arranged(token, null,
                    lcBody(insertContract(partner, branchA, "USD", "APPROVED", null)), null);
            case "getLetterOfCredit" -> new Arranged(token, draftLc(approvedContract()).toString(), null, null);
            case "updateLetterOfCredit", "changeLetterOfCreditStatus" -> {
                UUID contract = approvedContract();
                UUID id = draftLc(contract);
                String body = "updateLetterOfCredit".equals(op.operationId()) ? lcBody(contract)
                        : json("toStatus", "ISSUED");
                yield new Arranged(token, id.toString(), body, etag(versionOf("letter_of_credit", id)));
            }
            case "listJobs", "summary", "listRuns", "runNow", "schedule", "updateSchedule", "scheduleHistory" ->
                    new Arranged(token, null, bodyFor(op, null), null);
            default -> throw new IllegalStateException("Chưa có fixture cho " + op.operationId());
        };
    }

    private UUID approvedContract() {
        return insertContract(partner, branchA, "USD", "APPROVED", null);
    }

    private UUID draftLc(UUID contract) {
        return insertLc(contract, null, "DRAFT", today().plusDays(30), today().plusDays(60), null);
    }

    private static String lcBody(UUID contract) {
        return json("lcNo", "LC-" + suffix(), "contractId", contract.toString(), "issuingBank", "Ngân hàng",
                "amount", "5000", "issueDate", today().toString(),
                "latestShipmentDate", today().plusDays(30).toString(),
                "expiryDate", today().plusDays(60).toString());
    }

    private UUID draftContract() {
        return insertContract(partner, branchA, "USD", "DRAFT", null);
    }

    private UUID draftOrder() {
        UUID contract = insertContract(partner, branchA, "USD", "APPROVED", null);
        return insertOrder(contract, partner, branchA, "USD", "DRAFT", null);
    }

    /** Thực thể ngoài phạm vi: chi nhánh khác, hoặc đối tác khác với thao tác của cổng đối tác. */
    private UUID foreignId(Operation op) {
        if ("confirmOrderByPartner".equals(op.operationId())) {
            UUID other = insertPartner();
            return insertOrder(insertContract(other, branchA, "USD", "APPROVED", null), other, branchA, "USD",
                    "APPROVED", null);
        }
        UUID contract = insertContract(partner, branchB, "USD", "DRAFT", null);
        if (op.path().startsWith("/orders")) {
            return insertOrder(contract, partner, branchB, "USD", "DRAFT", null);
        }
        if (op.path().startsWith("/letters-of-credit")) {
            return draftLc(contract);
        }
        return contract;
    }

    private String bodyFor(Operation op, UUID contractId) {
        return switch (op.operationId()) {
            case "createContract", "updateContract" -> contractBody(partner, branchA, "USD", "1000");
            case "createOrder", "updateOrder" -> orderBody(contractId, product);
            case "rejectContract", "rejectOrder" -> json("reason", "Không đạt");
            case "cancelOrder" -> json("reason", "Khách hủy");
            case "confirmOrderByPartner" -> json("decision", "CONFIRMED");
            case "createLetterOfCredit", "updateLetterOfCredit" -> lcBody(contractId);
            case "changeLetterOfCreditStatus" -> json("toStatus", "ISSUED");
            case "updateSchedule" -> json("cron", "0 30 7 * * *", "timeZone", "Asia/Ho_Chi_Minh", "enabled", true);
            default -> null;
        };
    }

    /** Người dùng có quyền và phạm vi: cổng đối tác dùng đối tác của mình, còn lại là nhân viên chi nhánh A. */
    private String tokenFor(Operation op) {
        if (op.scopes().equals(List.of("PARTNER"))) {
            return registerPartner(partner);
        }
        return register(internalWith(op.requiredPermission(), Set.of(branchA), Set.of("USD")));
    }

    private AccessContext internalWith(String permission, Set<UUID> branches, Set<String> currencies) {
        String role = MATRIX.rolesGranting(permission).stream()
                .filter(r -> "INTERNAL".equalsIgnoreCase(MATRIX.role(r).realm()))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Không có role nội bộ nào có " + permission));
        return internalContext(role, branches, currencies, Map.of());
    }

    private AccessContext internalWithout(String permission) {
        String role = MATRIX.roles().stream()
                .filter(r -> "INTERNAL".equalsIgnoreCase(r.realm()) && !r.permissions().contains(permission))
                .map(r -> r.code())
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Mọi role nội bộ đều có " + permission));
        return internalContext(role, Set.of(branchA), Set.of("USD"), Map.of());
    }

    private MockHttpServletResponse send(Operation op, String token, String id, String body, String ifMatch)
            throws Exception {
        String url = API + op.path().replace("{id}", id == null ? UUID.randomUUID().toString() : id)
                .replace("{name}", LcDeadlineReminderJob.JOB);
        MockHttpServletRequestBuilder req = MockMvcRequestBuilders.request(HttpMethod.valueOf(op.method()), url)
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON);
        if (!"GET".equals(op.method())) {
            req.header("Idempotency-Key", UUID.randomUUID().toString());
        }
        if (ifMatch != null) {
            req.header("If-Match", ifMatch);
        }
        if (body != null) {
            req.content(body);
        }
        return mvc.perform(req).andReturn().getResponse();
    }

    private static String expectStatus(MockHttpServletResponse r, int status, String code) throws Exception {
        if (r.getStatus() != status) {
            return describe(r);
        }
        String actual = JSON.readTree(r.getContentAsString()).path("code").asString();
        return code.equals(actual) ? null : "mã " + actual + " thay vì " + code;
    }

    private static String describe(MockHttpServletResponse r) throws Exception {
        return "HTTP " + r.getStatus() + " " + r.getContentAsString();
    }

    private record Arranged(String token, String id, String body, String ifMatch) {
    }
}
