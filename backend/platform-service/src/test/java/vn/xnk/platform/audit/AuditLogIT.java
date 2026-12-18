package vn.xnk.platform.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.platform.PlatformServiceApplication;

/**
 * Nhật ký kiểm toán (FR-030, FR-031, FR-032, R11, R18): consumer ghi bản ghi CHANGE và ACCESS,
 * giá trị nhạy cảm đã che, sự kiện giao lặp không tạo bản ghi thứ hai, và {@code platform.audit_log}
 * không sửa được, không xóa được. Mỗi test dùng thực thể riêng nên không phụ thuộc thứ tự chạy
 * (bảng nhật ký không xóa được nên không dọn giữa các test).
 */
@SpringBootTest(classes = PlatformServiceApplication.class, properties = {
        "xnk.outbox.relay.enabled=false",
        "xnk.access-context.listener.enabled=false"})
class AuditLogIT {

    private static final String TOPIC = "xnk.audit.v1";
    private static final String RAW_TAX_NO = "0312345678";
    private static final String RAW_BANK_ACCOUNT = "0011002233445566";
    private static final ObjectMapper JSON = new ObjectMapper();

    private static final PostgreSQLContainer POSTGRES =
            new PostgreSQLContainer(DockerImageName.parse("postgres:19"));
    private static final KafkaContainer KAFKA =
            new KafkaContainer(DockerImageName.parse("apache/kafka:3.9.1"));
    private static final GenericContainer<?> REDIS =
            new GenericContainer<>(DockerImageName.parse("redis:7-alpine")).withExposedPorts(6379);

    static {
        POSTGRES.start();
        KAFKA.start();
        REDIS.start();
    }

    @Autowired
    private KafkaTemplate<String, String> kafka;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private AuditLogController controller;

    @MockitoBean
    private AccessContextResolver resolver;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.kafka.bootstrap-servers", KAFKA::getBootstrapServers);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
        registry.add("xnk.storage.minio.access-key", () -> "test-access");
        registry.add("xnk.storage.minio.secret-key", () -> "test-secret-key");
    }


    @Test
    void storesAccessAndChangeEntriesWithSensitiveValuesMasked() throws Exception {
        UUID document = Ids.newUuidV7();
        publish(envelope(Ids.newUuidV7(), "CHANGE", "document.update", "document", document,
                Ids.newUuidV7(), Ids.newUuidV7(),
                Map.of("taxNo", RAW_TAX_NO, "status", "DRAFT"),
                Map.of("taxNo", RAW_TAX_NO, "bankAccount", Map.of("number", RAW_BANK_ACCOUNT),
                        "status", "SUBMITTED")));
        publish(envelope(Ids.newUuidV7(), "ACCESS", "document.download", "document", document,
                Ids.newUuidV7(), Ids.newUuidV7(), null, null));

        awaitCount("SELECT count(*) FROM platform.audit_log WHERE entity_id = ?", 2, document.toString());

        assertThat(jdbc.queryForList(
                "SELECT kind FROM platform.audit_log WHERE entity_id = ? ORDER BY kind", String.class,
                document.toString())).containsExactly("ACCESS", "CHANGE");

        String before = jdbc.queryForObject(
                "SELECT before::text FROM platform.audit_log WHERE entity_id = ? AND kind = 'CHANGE'",
                String.class, document.toString());
        String after = jdbc.queryForObject(
                "SELECT after::text FROM platform.audit_log WHERE entity_id = ? AND kind = 'CHANGE'",
                String.class, document.toString());
        assertThat(before).contains("****5678").doesNotContain(RAW_TAX_NO);
        assertThat(after).contains("****5678").contains("SUBMITTED")
                .doesNotContain(RAW_TAX_NO).doesNotContain(RAW_BANK_ACCOUNT);
    }

    @Test
    void redeliveredEventIsStoredOnlyOnce() throws Exception {
        UUID document = Ids.newUuidV7();
        EventEnvelope same = envelope(Ids.newUuidV7(), "CHANGE", "document.approve", "document", document,
                Ids.newUuidV7(), Ids.newUuidV7(), null, Map.of("status", "APPROVED"));

        publish(same);
        publish(same);
        // Sự kiện mốc: khi nó đã được ghi thì các lần giao lặp trước đó đã được xử lý xong.
        publish(envelope(Ids.newUuidV7(), "CHANGE", "document.reject", "document", document,
                Ids.newUuidV7(), Ids.newUuidV7(), null, Map.of("status", "REJECTED")));

        awaitCount("SELECT count(*) FROM platform.audit_log WHERE entity_id = ? AND action = 'document.reject'",
                1, document.toString());
        assertThat(count("SELECT count(*) FROM platform.audit_log WHERE source_event_id = ?",
                same.eventId())).isEqualTo(1);
    }

    @Test
    void auditLogCannotBeUpdatedDeletedOrTruncated() throws Exception {
        UUID order = Ids.newUuidV7();
        publish(envelope(Ids.newUuidV7(), "ACCESS", "order.read", "order", order,
                Ids.newUuidV7(), Ids.newUuidV7(), null, null));
        awaitCount("SELECT count(*) FROM platform.audit_log WHERE entity_id = ?", 1, order.toString());

        assertThatThrownBy(() -> jdbc.update(
                "UPDATE platform.audit_log SET action = 'tampered' WHERE entity_id = ?", order.toString()))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update(
                "DELETE FROM platform.audit_log WHERE entity_id = ?", order.toString()))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> jdbc.execute("TRUNCATE platform.audit_log"))
                .isInstanceOf(DataAccessException.class);

        assertThat(count("SELECT count(*) FROM platform.audit_log WHERE entity_id = ? AND action = 'tampered'",
                order.toString())).isZero();
        assertThat(count("SELECT count(*) FROM platform.audit_log WHERE entity_id = ?", order.toString()))
                .isEqualTo(1);
    }

    @Test
    void listIsScopedToVisibleBranchAndPaginatedByCursor() throws Exception {
        UUID myBranch = Ids.newUuidV7();
        UUID otherBranch = Ids.newUuidV7();
        UUID partner = Ids.newUuidV7();
        publish(envelope(Ids.newUuidV7(), "CHANGE", "order.update", "order", Ids.newUuidV7(),
                myBranch, partner, null, Map.of("status", "A")));
        publish(envelope(Ids.newUuidV7(), "ACCESS", "order.read", "order", Ids.newUuidV7(),
                myBranch, partner, null, null));
        publish(envelope(Ids.newUuidV7(), "ACCESS", "order.read", "order", Ids.newUuidV7(),
                otherBranch, partner, null, null));
        awaitCount("SELECT count(*) FROM platform.audit_log WHERE branch_id = ?", 2, myBranch);
        awaitCount("SELECT count(*) FROM platform.audit_log WHERE branch_id = ?", 1, otherBranch);

        when(resolver.current()).thenReturn(context(Set.of("audit:view"), Set.of(myBranch)));

        CursorPage<AuditLogController.AuditLogView> first =
                controller.listAuditLogs(1, null, null, null, null, null, null, null);
        assertThat(first.items()).hasSize(1);
        assertThat(first.nextCursor()).isNotNull();

        CursorPage<AuditLogController.AuditLogView> second =
                controller.listAuditLogs(1, first.nextCursor(), null, null, null, null, null, null);
        assertThat(second.items()).hasSize(1);
        assertThat(second.nextCursor()).isNull();

        List<AuditLogController.AuditLogView> all = new ArrayList<>(first.items());
        all.addAll(second.items());
        assertThat(all).extracting(AuditLogController.AuditLogView::branchId).containsOnly(myBranch);
        assertThat(all).extracting(AuditLogController.AuditLogView::kind).containsExactlyInAnyOrder("CHANGE", "ACCESS");
    }

    @Test
    void listRequiresAuditViewPermission() {
        when(resolver.current()).thenReturn(context(Set.of("order:read"), Set.of(Ids.newUuidV7())));

        assertThatThrownBy(() -> controller.listAuditLogs(null, null, null, null, null, null, null, null))
                .isInstanceOf(ApiException.class);
    }

    private static AccessContext context(Set<String> permissions, Set<UUID> branches) {
        return new AccessContext(Ids.newUuidV7(), "it-user", Realm.INTERNAL, permissions, branches,
                Set.of(), Set.of(), Map.of());
    }

    private EventEnvelope envelope(UUID eventId, String kind, String action, String entityType, UUID entityId,
            UUID branchId, UUID partnerId, Map<String, Object> before, Map<String, Object> after) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("kind", kind);
        payload.put("action", action);
        payload.put("entityType", entityType);
        payload.put("entityId", entityId.toString());
        payload.put("branchId", branchId.toString());
        payload.put("partnerId", partnerId.toString());
        payload.put("before", before);
        payload.put("after", after);
        return new EventEnvelope(eventId, "audit.entry", 1, Instant.now(), "AuditEntry", entityId, "trace-it",
                new EventEnvelope.Actor(Ids.newUuidV7(), branchId, partnerId, null),
                JSON.valueToTree(payload));
    }

    private void publish(EventEnvelope envelope) throws Exception {
        kafka.send(TOPIC, envelope.aggregateId().toString(), JSON.writeValueAsString(envelope)).get();
    }

    private void awaitCount(String sql, long expected, Object... args) throws InterruptedException {
        long deadline = System.nanoTime() + Duration.ofSeconds(60).toNanos();
        long actual = -1;
        while (System.nanoTime() < deadline) {
            actual = count(sql, args);
            if (actual >= expected) {
                return;
            }
            Thread.sleep(200);
        }
        throw new AssertionError("Hết thời gian chờ: " + sql + " có " + actual + ", cần " + expected);
    }

    private long count(String sql, Object... args) {
        Long n = jdbc.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }
}
