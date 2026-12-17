package vn.xnk.common.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestApplication;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Bộ đệm AccessContext (R7, US tình huống phân quyền): xóa đệm khi có user.scope_changed,
 * dùng bản cũ khi master lỗi, từ chối khi bản cũ quá hạn (fail closed).
 */
@SpringBootTest(classes = TestApplication.class, properties = {
        "xnk.access-context.ttl=PT1S",
        "xnk.access-context.stale-ttl=PT4S",
        "xnk.access-context.listener.enabled=false",
        "spring.kafka.listener.auto-startup=false"})
class AccessContextCacheIT {

    private static HttpServer master;
    private static final AtomicInteger MASTER_CALLS = new AtomicInteger();
    private static final AtomicBoolean MASTER_FAILING = new AtomicBoolean();
    private static final AtomicBoolean MASTER_UNKNOWN = new AtomicBoolean();

    @Autowired
    private AccessContextCache cache;

    @Autowired
    private AccessContextInvalidationConsumer consumer;

    @BeforeAll
    static void startFakeMaster() throws IOException {
        master = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        master.createContext("/internal/users/", exchange -> {
            MASTER_CALLS.incrementAndGet();
            if (MASTER_FAILING.get()) {
                exchange.sendResponseHeaders(500, -1);
                exchange.close();
                return;
            }
            if (MASTER_UNKNOWN.get()) {
                exchange.sendResponseHeaders(404, -1);
                exchange.close();
                return;
            }
            String sub = exchange.getRequestURI().getPath().split("/")[3];
            String body = """
                    {"userId":"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33","keycloakSub":"%s","realm":"INTERNAL",
                     "permissions":["order:read"],"branchIds":["0194c5e0-0000-7000-8000-000000000001"],
                     "partnerIds":[],"currencies":["USD"],"valueLimits":{"USD":"100000.0000"}}
                    """.formatted(sub);
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
        });
        master.start();
    }

    @AfterAll
    static void stopFakeMaster() {
        if (master != null) {
            master.stop(0);
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
        registry.add("xnk.security.master-base-url",
                () -> "http://localhost:" + master.getAddress().getPort());
    }

    @Test
    void secondReadIsServedFromCache() {
        String sub = UUID.randomUUID().toString();
        int before = MASTER_CALLS.get();

        cache.get(sub);
        cache.get(sub);

        assertThat(MASTER_CALLS.get() - before).isEqualTo(1);
    }

    @Test
    void userScopeChangedEventEvictsCachedContext() {
        String sub = UUID.randomUUID().toString();
        cache.get(sub);
        int before = MASTER_CALLS.get();

        consumer.handle("""
                {"eventId":"0194c5e0-6f6a-7c3a-8a10-2f6f0e4d9b11","eventType":"user.scope_changed",
                 "schemaVersion":1,"occurredAt":"2026-12-17T08:30:00Z","aggregateType":"User",
                 "aggregateId":"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33",
                 "actor":{"userId":null,"branchId":null,"partnerId":null,"system":"master"},
                 "payload":{"userId":"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33","keycloakSub":"%s"}}
                """.formatted(sub));
        cache.get(sub);

        assertThat(MASTER_CALLS.get() - before).isEqualTo(1);
    }

    @Test
    void staleCopyIsUsedWhenMasterFailsThenRefusedAfterStaleTtl() throws InterruptedException {
        String sub = UUID.randomUUID().toString();
        cache.get(sub); // bản tươi TTL 1s, bản cũ TTL 4s
        MASTER_FAILING.set(true);
        try {
            Thread.sleep(1500); // bản tươi hết hạn, bản cũ còn
            AccessContext stale = cache.get(sub);
            assertThat(stale.keycloakSub()).isEqualTo(sub);

            Thread.sleep(3500); // quá 4s tính từ lần lấy thành công gần nhất
            assertThatThrownBy(() -> cache.get(sub))
                    .isInstanceOfSatisfying(ApiException.class,
                            ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
        } finally {
            MASTER_FAILING.set(false);
        }
    }

    @Test
    void unknownOrDisabledUserIsDenied() {
        MASTER_UNKNOWN.set(true);
        try {
            String sub = UUID.randomUUID().toString();
            assertThatThrownBy(() -> cache.get(sub))
                    .isInstanceOfSatisfying(ApiException.class,
                            ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.ACCESS_DENIED));
        } finally {
            MASTER_UNKNOWN.set(false);
        }
    }
}
