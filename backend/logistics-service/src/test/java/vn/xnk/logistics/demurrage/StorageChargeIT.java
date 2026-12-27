package vn.xnk.logistics.demurrage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** F2: ngày miễn phí, mốc container, phí ước tính và danh sách rủi ro qua API. */
class StorageChargeIT extends LogisticsIntegrationTest {

    private static final Set<String> MANAGER = Set.of("shipment:read", "shipment:manage");
    private static final String FREE_TIME = """
            {"demurrageFreeDays":5,"detentionFreeDays":7,"demurrageDailyRate":"50.25","detentionDailyRate":"30",
             "currency":"USD"}""";

    @Autowired
    private PlatformTransactionManager transactions;

    private final LocalDate today = BusinessDates.today(Clock.systemUTC());
    private UUID branch;
    private UUID partner;
    private String token;

    @BeforeEach
    void fixtures() {
        branch = insertBranch();
        partner = UUID.randomUUID();
        token = register(internal(sub(), MANAGER, branch));
    }

    @Test
    void freeTimeIsStoredEncryptedReturnedAndReplacedAsAWhole() throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", null);

        setFreeTime(shipment, 0, FREE_TIME)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.freeTime.demurrageFreeDays").value(5))
                .andExpect(jsonPath("$.freeTime.detentionFreeDays").value(7))
                .andExpect(jsonPath("$.freeTime.demurrageDailyRate").value("50.2500"))
                .andExpect(jsonPath("$.freeTime.currency").value("USD"))
                .andExpect(jsonPath("$.version").value(1));
        assertThat(jdbc.queryForObject("SELECT demurrage_daily_rate FROM shipment WHERE id = ?", String.class,
                shipment)).startsWith("enc:");
        assertThat(countChangeAudit(shipment, "shipment.free_time")).isEqualTo(1);

        setFreeTime(shipment, 0, FREE_TIME).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"));
        setFreeTime(shipment, 1, "{\"detentionFreeDays\":0}").andExpect(status().isOk())
                .andExpect(jsonPath("$.freeTime.demurrageFreeDays").isEmpty())
                .andExpect(jsonPath("$.freeTime.detentionFreeDays").value(0))
                .andExpect(jsonPath("$.freeTime.demurrageDailyRate").isEmpty())
                .andExpect(jsonPath("$.freeTime.currency").isEmpty());
    }

    @Test
    void freeTimeNeedsIfMatch() throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", null);
        mvc.perform(auth(put(API + "/shipments/{id}/free-time", shipment)).content(FREE_TIME))
                .andExpect(status().isPreconditionRequired());
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', value = {
        "{\"demurrageDailyRate\":\"10\"} | currency",
        "{\"demurrageDailyRate\":\"-1\",\"currency\":\"USD\"} | demurrageDailyRate",
        "{\"detentionDailyRate\":\"1.23456\",\"currency\":\"USD\"} | detentionDailyRate",
        "{\"detentionDailyRate\":\"1e5\",\"currency\":\"USD\"} | detentionDailyRate",
        "{\"demurrageFreeDays\":-1} | demurrageFreeDays",
        "{\"detentionFreeDays\":91} | detentionFreeDays",
        "{\"currency\":\"usd\"} | currency"})
    void invalidFreeTimeIsRejected(String body, String field) throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", null);
        setFreeTime(shipment, 0, body).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors[0].field").value(field));
    }

    @Test
    void airShipmentsHaveNoFreeTimeAndChangingToAirClearsIt() throws Exception {
        UUID air = shipment(branch, "ARRIVED", null);
        jdbc.update("UPDATE shipment SET mode = 'AIR' WHERE id = ?", air);
        setFreeTime(air, 0, FREE_TIME).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        UUID booked = shipment(branch, "BOOKED", null);
        setFreeTime(booked, 0, FREE_TIME).andExpect(status().isOk());
        UUID order = jdbc.queryForObject("SELECT order_id FROM shipment WHERE id = ?", UUID.class, booked);
        mvc.perform(auth(patch(API + "/shipments/{id}", booked)).header("If-Match", "\"1\"")
                        .content("{\"orderId\":\"" + order + "\",\"mode\":\"AIR\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.freeTime.demurrageFreeDays").isEmpty());
    }

    @Test
    void cancelledShipmentRefusesFreeTimeAndMilestones() throws Exception {
        UUID shipment = shipment(branch, "CANCELLED", null);
        UUID container = container(shipment, "MSCU0000001", null, null);

        setFreeTime(shipment, 0, FREE_TIME).andExpect(status().isConflict());
        setMilestones(shipment, container, today, null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_STATE_TRANSITION"));
    }

    @Test
    void milestonesFollowTheDateRules() throws Exception {
        UUID shipment = shipment(branch, "CLOSED", today.minusDays(5));
        UUID container = container(shipment, "MSCU0000001", null, null);

        expectInvalid(setMilestones(shipment, container, null, today), "emptyReturnedDate");
        expectInvalid(setMilestones(shipment, container, today.minusDays(6), null), "gateOutDate");
        expectInvalid(setMilestones(shipment, container, today.plusDays(1), null), "gateOutDate");
        expectInvalid(setMilestones(shipment, container, today, today.plusDays(1)), "emptyReturnedDate");
        expectInvalid(setMilestones(shipment, container, today.minusDays(1), today.minusDays(2)),
                "emptyReturnedDate");

        setMilestones(shipment, container, today.minusDays(5), today.minusDays(5)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(container.toString()))
                .andExpect(jsonPath("$.gateOutDate").value(today.minusDays(5).toString()))
                .andExpect(jsonPath("$.emptyReturnedDate").value(today.minusDays(5).toString()));
        assertThat(countChangeAudit(shipment, "shipment.container_milestones")).isEqualTo(1);

        setMilestones(shipment, container, null, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.gateOutDate").isEmpty());
    }

    @Test
    void savingMilestonesMakesAnOlderIfMatchStale() throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", today.minusDays(5));
        UUID container = container(shipment, "MSCU0000001", null, null);

        setMilestones(shipment, container, today, null).andExpect(status().isOk());
        setFreeTime(shipment, 0, FREE_TIME).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"));
    }

    /** Giao dịch khác sửa lô nhưng chưa commit: yêu cầu ghi mốc đọc phiên bản cũ, chờ khóa dòng, rồi nhận 409. */
    @Test
    void aConcurrentShipmentChangeTurnsTheMilestoneWriteIntoAConflict() throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", today.minusDays(5));
        UUID container = container(shipment, "MSCU0000001", null, null);

        try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
            Future<Integer> write = new TransactionTemplate(transactions).execute(tx -> {
                jdbc.update("UPDATE shipment SET version = version + 1 WHERE id = ?", shipment);
                Future<Integer> pending = pool.submit(() ->
                        setMilestones(shipment, container, today, null).andReturn().getResponse().getStatus());
                awaitBlockedByThisTransaction();
                return pending;
            });
            assertThat(write.get(30, TimeUnit.SECONDS)).isEqualTo(409);
        }
        assertThat(jdbc.queryForObject("SELECT gate_out_date FROM container WHERE id = ?", LocalDate.class,
                container)).isNull();
    }

    private void awaitBlockedByThisTransaction() {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
        while (Boolean.FALSE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM pg_locks l "
                + "WHERE NOT l.granted AND pg_backend_pid() = ANY (pg_blocking_pids(l.pid)))", Boolean.class))) {
            if (System.nanoTime() > deadline) {
                throw new IllegalStateException("Yêu cầu ghi mốc không chờ khóa của giao dịch này");
            }
            LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(20));
        }
    }

    @Test
    void milestonesOfAContainerInAnotherShipmentAreNotFound() throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", null);
        UUID foreign = container(shipment(insertBranch(), "ARRIVED", null), "MSCU0000009", null, null);

        setMilestones(shipment, foreign, today, null).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT gate_out_date FROM container WHERE id = ?", LocalDate.class, foreign))
                .isNull();
    }

    /** Review Focus 3: lưu lại danh sách container không làm mất id và các mốc ngày; trường chỉ đọc bị bỏ qua. */
    @Test
    void savingTheContainerListKeepsIdsAndMilestones() throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", today.minusDays(3));
        UUID kept = container(shipment, "MSCU0000001", today.minusDays(2), today.minusDays(1));
        UUID dropped = container(shipment, "MSCU0000002", today.minusDays(2), null);

        mvc.perform(auth(put(API + "/shipments/{id}/containers", shipment)).content("""
                        [{"containerNo":"TEMU0000003","id":"%s","gateOutDate":"%s"},
                         {"containerNo":" mscu0000001 ","type":"20GP","sealNo":"S1","id":"khong-phai-uuid",
                          "gateOutDate":"2020-01-01","emptyReturnedDate":"sai"}]""".formatted(dropped, today)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].containerNo").value("TEMU0000003"))
                .andExpect(jsonPath("$[0].gateOutDate").isEmpty())
                .andExpect(jsonPath("$[1].id").value(kept.toString()))
                .andExpect(jsonPath("$[1].type").value("20GP"))
                .andExpect(jsonPath("$[1].sealNo").value("S1"))
                .andExpect(jsonPath("$[1].gateOutDate").value(today.minusDays(2).toString()))
                .andExpect(jsonPath("$[1].emptyReturnedDate").value(today.minusDays(1).toString()));

        mvc.perform(auth(get(API + "/shipments/{id}", shipment))).andExpect(status().isOk())
                .andExpect(jsonPath("$.containers", hasSize(2)))
                .andExpect(jsonPath("$.containers[0].id").value(kept.toString()))
                .andExpect(jsonPath("$.containers[0].gateOutDate").value(today.minusDays(2).toString()));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM container WHERE id = ?", Long.class, dropped)).isZero();
    }

    @Test
    void storageChargesListEveryTrackedKindOfEveryContainer() throws Exception {
        UUID shipment = shipment(branch, "ARRIVED", today.minusDays(9));
        container(shipment, "MSCU0000001", null, null);
        container(shipment, "MSCU0000002", today.minusDays(6), null);
        setFreeTime(shipment, 0, FREE_TIME).andExpect(status().isOk());

        mvc.perform(auth(get(API + "/shipments/{id}/storage-charges", shipment))).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].state", contains("EXCEEDED", "NOT_STARTED", "STOPPED", "EXPIRING")))
                .andExpect(jsonPath("$[*].kind", contains("DEMURRAGE", "DETENTION", "DEMURRAGE", "DETENTION")))
                // ata cách đây 9 ngày, 5 ngày miễn phí: hết hạn cách đây 5 ngày.
                .andExpect(jsonPath("$[0].lastFreeDate").value(today.minusDays(5).toString()))
                .andExpect(jsonPath("$[0].daysLeft").value(-5))
                .andExpect(jsonPath("$[0].chargeableDays").value(5))
                .andExpect(jsonPath("$[0].estimatedAmount").value("251.2500"))
                .andExpect(jsonPath("$[0].currency").value("USD"))
                .andExpect(jsonPath("$[1].lastFreeDate").isEmpty())
                .andExpect(jsonPath("$[2].chargeableDays").value(0))
                .andExpect(jsonPath("$[3].daysLeft").value(0));

        setFreeTime(shipment, 1, "{\"demurrageFreeDays\":5}").andExpect(status().isOk());
        mvc.perform(auth(get(API + "/shipments/{id}/storage-charges", shipment)))
                .andExpect(jsonPath("$[*].kind", contains("DEMURRAGE", "DEMURRAGE")))
                .andExpect(jsonPath("$[0].estimatedAmount").isEmpty());
    }

    @Test
    void demurrageOfADeliveredShipmentWithoutGateOutDateStopsWithoutAnAmount() throws Exception {
        UUID shipment = shipment(branch, "DELIVERED", today.minusDays(90));
        container(shipment, "MSCU0000001", null, null);
        container(shipment, "MSCU0000002", today.minusDays(83), null);
        setFreeTime(shipment, 0, FREE_TIME).andExpect(status().isOk());

        mvc.perform(auth(get(API + "/shipments/{id}/storage-charges", shipment))).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].state", contains("STOPPED", "NOT_STARTED", "STOPPED", "EXCEEDED")))
                .andExpect(jsonPath("$[0].lastFreeDate").value(today.minusDays(86).toString()))
                .andExpect(jsonPath("$[0].chargeableDays").value(0))
                .andExpect(jsonPath("$[0].estimatedAmount").isEmpty())
                // Có ngày lấy container thì vẫn tính đúng theo ngày đó: quá 3 ngày.
                .andExpect(jsonPath("$[2].chargeableDays").value(3))
                .andExpect(jsonPath("$[2].estimatedAmount").value("150.7500"));
    }

    @Test
    void risksAreOpenOnlyNearestFirstScopedAndCutAfterSorting() throws Exception {
        // Lô rủi ro nhất được tạo sau cùng, nên cắt trang trước khi sắp xếp sẽ bỏ sót nó.
        tracked(branch, "ARRIVED", today, "RUNN0000001", null, null);
        tracked(branch, "ARRIVED", null, "NOTS0000001", null, null);
        tracked(branch, "CANCELLED", today.minusDays(50), "CANC0000001", null, null);
        tracked(branch, "CLOSED", today.minusDays(50), "RETU0000001", today.minusDays(40), today.minusDays(39));
        // Đã giao hoặc đã đóng mà chưa nhập ngày lấy container: demurrage không còn là rủi ro đang chạy.
        tracked(branch, "DELIVERED", today.minusDays(90), "LEFT0000001", null, null);
        tracked(branch, "CLOSED", today.minusDays(90), "LEFT0000002", null, null);
        tracked(insertBranch(), "ARRIVED", today.minusDays(60), "FORE0000001", null, null);
        tracked(branch, "ARRIVED", today.minusDays(8), "EXPI0000001", null, null);
        tracked(branch, "DELIVERED", today.minusDays(40), "OVER0000001", today.minusDays(30), null);

        mvc.perform(auth(get(API + "/storage-risks"))).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].containerNo", contains("OVER0000001", "EXPI0000001", "RUNN0000001")))
                .andExpect(jsonPath("$[*].state", contains("EXCEEDED", "EXPIRING", "RUNNING")))
                .andExpect(jsonPath("$[0].kind").value("DETENTION"));
        mvc.perform(auth(get(API + "/storage-risks").param("limit", "1")))
                .andExpect(jsonPath("$[*].containerNo", contains("OVER0000001")));
        mvc.perform(auth(get(API + "/storage-risks").param("branchId", UUID.randomUUID().toString())))
                .andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(auth(get(API + "/storage-risks").param("limit", "0"))).andExpect(status().isBadRequest());
    }

    private static void expectInvalid(ResultActions result, String field) throws Exception {
        result.andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors[0].field").value(field));
    }

    private ResultActions setFreeTime(UUID shipment, long version, String body) throws Exception {
        return mvc.perform(auth(put(API + "/shipments/{id}/free-time", shipment))
                .header("If-Match", "\"" + version + "\"").content(body));
    }

    private ResultActions setMilestones(UUID shipment, UUID container, LocalDate gateOut, LocalDate returned)
            throws Exception {
        return mvc.perform(auth(put(API + "/shipments/{id}/containers/{c}/milestones", shipment, container))
                .content("{\"gateOutDate\":" + json(gateOut) + ",\"emptyReturnedDate\":" + json(returned) + "}"));
    }

    private static String json(LocalDate date) {
        return date == null ? "null" : "\"" + date + "\"";
    }

    private MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder builder) {
        return builder.header("Authorization", "Bearer " + token).contentType("application/json");
    }

    /** Lô SEA theo dõi cả hai loại phí, mỗi loại 10 ngày miễn phí, có một container. */
    private void tracked(UUID branchId, String status, LocalDate ata, String no, LocalDate gateOut,
            LocalDate returned) {
        UUID id = shipment(branchId, status, ata);
        jdbc.update("UPDATE shipment SET demurrage_free_days = 10, detention_free_days = 10 WHERE id = ?", id);
        container(id, no, gateOut, returned);
    }

    private UUID shipment(UUID branchId, String status, LocalDate ata) {
        UUID id = insertShipment(insertRefOrder(partner, branchId, "USD"), partner, branchId, status);
        if (ata != null) {
            jdbc.update("UPDATE shipment SET ata = ? WHERE id = ?",
                    Timestamp.from(ata.atStartOfDay(BusinessDates.ZONE).toInstant()), id);
        }
        return id;
    }

    private UUID container(UUID shipment, String no, LocalDate gateOut, LocalDate returned) {
        return insertContainer(shipment, no, gateOut, returned);
    }
}
