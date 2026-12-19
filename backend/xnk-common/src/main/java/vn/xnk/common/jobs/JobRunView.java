package vn.xnk.common.jobs;

import java.time.Instant;
import java.util.UUID;

/** Một dòng lịch sử chạy job (GET .../jobs/{name}/runs). {@code durationMs} là null khi lần chạy chưa kết thúc. */
public record JobRunView(UUID id, String jobName, String trigger, String status, Instant startedAt,
        Instant finishedAt, Long durationMs, Integer processed, Integer failed, String errorMessage,
        String triggeredBy) {
}
