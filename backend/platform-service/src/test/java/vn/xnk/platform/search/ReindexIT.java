package vn.xnk.platform.search;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import net.javacrumbs.shedlock.core.LockConfiguration;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.core.SimpleLock;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * T190 (R16, R21): job {@code reindex-opensearch} dựng lại chỉ mục từ PostgreSQL ({@code platform.search_document})
 * sau khi chỉ mục bị xóa; không chạy trùng đồng thời (409 khi job khác đang giữ khóa).
 */
class ReindexIT extends AbstractPlatformIT {

    private static final String PATH = "/api/platform/v1/search";
    private static final String REINDEX_PATH = "/api/platform/v1/reindex";
    private static final String LOCK_NAME = "reindex-opensearch";

    @Autowired
    private LockProvider lockProvider;

    @Test
    void reindexRebuildsOpenSearchIndexFromPostgres() throws Exception {
        String token = "reindex" + Long.toHexString(System.nanoTime());
        UUID branch = Ids.newUuidV7();
        String sub = "sub-reindex-" + branch;
        grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of("report:view", "user:manage"), Set.of(branch)));

        for (int i = 0; i < 3; i++) {
            jdbc.update("""
                    INSERT INTO platform.search_document (id, doc_type, branch_id, partner_id, currency, no, title,
                        status, updated_at)
                    VALUES (?, 'order', ?, ?, 'USD', ?, ?, 'APPROVED', now())
                    """, Ids.newUuidV7(), branch, Ids.newUuidV7(), "DH-" + i, "Đơn " + token + " " + i);
        }
        deleteIndex("orders");

        awaitLockFree();
        MvcResult started = call(MockMvcRequestBuilders.post(REINDEX_PATH), bearer(sub));
        assertStatus(started, 202);
        assertThat(JSON.readTree(started.getResponse().getContentAsString()).path("id").asString()).isNotBlank();

        await("chỉ mục được dựng lại từ PostgreSQL", Duration.ofSeconds(120), () -> {
            try {
                return searchCount(sub, token) == 3;
            } catch (Exception ex) {
                return false;
            }
        });
        assertThat(jdbc.queryForObject(
                "SELECT last_reindex_at IS NOT NULL FROM platform.search_index_state WHERE index_name = 'orders'",
                Boolean.class)).isTrue();
    }

    @Test
    void secondReindexIsRejectedWhileAnotherRunHoldsTheLock() throws Exception {
        UUID branch = Ids.newUuidV7();
        String sub = "sub-reindex-lock-" + branch;
        grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of("user:manage"), Set.of(branch)));

        awaitLockFree();
        Optional<SimpleLock> held = lockProvider.lock(new LockConfiguration(
                Instant.now(), LOCK_NAME, Duration.ofMinutes(5), Duration.ZERO));
        assertThat(held).isPresent();
        try {
            MvcResult conflict = call(MockMvcRequestBuilders.post(REINDEX_PATH), bearer(sub));
            assertStatus(conflict, 409);
        } finally {
            held.get().unlock();
        }
    }

    private void awaitLockFree() throws InterruptedException {
        await("khóa reindex được giải phóng", Duration.ofMinutes(2), () -> {
            Optional<SimpleLock> lock = lockProvider.lock(new LockConfiguration(
                    Instant.now(), LOCK_NAME, Duration.ofSeconds(1), Duration.ZERO));
            lock.ifPresent(SimpleLock::unlock);
            return lock.isPresent();
        });
    }

    private int searchCount(String sub, String token) throws Exception {
        MvcResult result = call(MockMvcRequestBuilders.get(PATH).param("q", token).param("types", "order")
                .param("limit", "100"), bearer(sub));
        // Khi chỉ mục orders đang được dựng lại, truy vấn có thể lỗi: trả -1 để vòng chờ thử lại.
        if (result.getResponse().getStatus() != 200) {
            return -1;
        }
        JsonNode items = JSON.readTree(result.getResponse().getContentAsString()).path("items");
        return items.size();
    }

    private static void deleteIndex(String index) throws Exception {
        String base = "http://" + InfraContainers.opensearch().getHost() + ":"
                + InfraContainers.opensearch().getMappedPort(9200);
        HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create(base + "/" + index))
                .DELETE().build(), HttpResponse.BodyHandlers.discarding());
    }
}
