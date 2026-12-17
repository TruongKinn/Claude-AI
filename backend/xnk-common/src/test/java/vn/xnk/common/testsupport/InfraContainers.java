package vn.xnk.common.testsupport;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Container dùng chung cho test tích hợp. Mỗi container chỉ khởi động khi test gọi tới nó
 * (tiết kiệm bộ nhớ Docker Desktop, R27). Ryuk dọn container khi JVM kết thúc.
 */
public final class InfraContainers {

    private static PostgreSQLContainer postgres;
    private static GenericContainer<?> redis;
    private static KafkaContainer kafka;
    private static GenericContainer<?> opensearch;
    private static GenericContainer<?> minio;
    private static GenericContainer<?> keycloak;
    private static GenericContainer<?> clamav;

    private InfraContainers() {
    }

    public static synchronized PostgreSQLContainer postgres() {
        if (postgres == null) {
            postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:19"));
            postgres.start();
        }
        return postgres;
    }

    public static synchronized GenericContainer<?> redis() {
        if (redis == null) {
            redis = new GenericContainer<>(DockerImageName.parse("redis:7-alpine")).withExposedPorts(6379);
            redis.start();
        }
        return redis;
    }

    public static synchronized KafkaContainer kafka() {
        if (kafka == null) {
            kafka = new KafkaContainer(DockerImageName.parse("apache/kafka:3.9.1"));
            kafka.start();
        }
        return kafka;
    }

    /** Chỉ khởi động khi một test cần tìm kiếm thật (FR-026). */
    public static synchronized GenericContainer<?> opensearch() {
        if (opensearch == null) {
            opensearch = new GenericContainer<>(DockerImageName.parse("opensearchproject/opensearch:2.19.0"))
                    .withExposedPorts(9200)
                    .withEnv("discovery.type", "single-node")
                    .withEnv("DISABLE_SECURITY_PLUGIN", "true")
                    .withEnv("OPENSEARCH_JAVA_OPTS", "-Xms512m -Xmx512m");
            opensearch.start();
        }
        return opensearch;
    }

    public static synchronized GenericContainer<?> minio() {
        if (minio == null) {
            minio = new GenericContainer<>(DockerImageName.parse("minio/minio:latest"))
                    .withExposedPorts(9000)
                    .withEnv("MINIO_ROOT_USER", "test-access")
                    .withEnv("MINIO_ROOT_PASSWORD", "test-secret-key")
                    .withCommand("server", "/data");
            minio.start();
        }
        return minio;
    }

    public static synchronized GenericContainer<?> keycloak() {
        if (keycloak == null) {
            keycloak = new GenericContainer<>(DockerImageName.parse("quay.io/keycloak/keycloak:26.0"))
                    .withExposedPorts(8080)
                    .withEnv("KC_BOOTSTRAP_ADMIN_USERNAME", "test-admin")
                    .withEnv("KC_BOOTSTRAP_ADMIN_PASSWORD", "test-admin-password")
                    .withCommand("start-dev");
            keycloak.start();
        }
        return keycloak;
    }

    public static synchronized GenericContainer<?> clamav() {
        if (clamav == null) {
            clamav = new GenericContainer<>(DockerImageName.parse("clamav/clamav:1.4"))
                    .withExposedPorts(3310);
            clamav.start();
        }
        return clamav;
    }

    /** Đăng ký PostgreSQL và Redis cho ngữ cảnh Spring. */
    public static void registerPostgresAndRedis(DynamicPropertyRegistry registry) {
        PostgreSQLContainer pg = postgres();
        registry.add("spring.datasource.url", pg::getJdbcUrl);
        registry.add("spring.datasource.username", pg::getUsername);
        registry.add("spring.datasource.password", pg::getPassword);
        GenericContainer<?> r = redis();
        registry.add("spring.data.redis.host", r::getHost);
        registry.add("spring.data.redis.port", () -> r.getMappedPort(6379));
    }

    public static void registerKafka(DynamicPropertyRegistry registry) {
        registry.add("spring.kafka.bootstrap-servers", () -> kafka().getBootstrapServers());
    }
}
