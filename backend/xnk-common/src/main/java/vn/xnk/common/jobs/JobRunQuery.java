package vn.xnk.common.jobs;

import java.time.Instant;

/**
 * Điều kiện lọc lịch sử chạy. {@code status}, {@code from} và {@code to} có thể null; {@code from} và {@code to}
 * so với started_at ({@code from} bao gồm, {@code to} không bao gồm).
 */
public record JobRunQuery(String job, JobRunStatus status, Instant from, Instant to, int page, int size) {
}
