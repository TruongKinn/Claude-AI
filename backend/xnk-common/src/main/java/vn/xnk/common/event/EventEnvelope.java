package vn.xnk.common.event;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * Phong bì sự kiện chung (contracts/events.md mục 1). Nội dung nghiệp vụ nằm trong {@code payload}.
 *
 * @param actor người thực hiện; với job hệ thống {@code userId = null} và {@code system} là tên job
 */
public record EventEnvelope(
        UUID eventId,
        String eventType,
        int schemaVersion,
        Instant occurredAt,
        String aggregateType,
        UUID aggregateId,
        String traceId,
        Actor actor,
        JsonNode payload) {

    public record Actor(UUID userId, UUID branchId, UUID partnerId, String system) {

        public static Actor user(UUID userId, UUID branchId, UUID partnerId) {
            return new Actor(userId, branchId, partnerId, null);
        }

        public static Actor system(String jobName) {
            return new Actor(null, null, null, jobName);
        }
    }
}
