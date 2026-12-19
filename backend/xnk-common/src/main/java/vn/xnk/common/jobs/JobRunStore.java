package vn.xnk.common.jobs;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.OffsetPage;

/**
 * Truy cập bảng {@code job_run} (SQL thuần, không JPA). Tên bảng không có tiền tố schema: schema của service
 * được đặt qua {@code spring.datasource.hikari.schema}, cùng cách với shedlock và outbox_event.
 */
@Component
public class JobRunStore {

    /** Một run RUNNING bị giám sát đánh dấu FAILED vì quá thời gian. */
    public record StuckRun(UUID id, String jobName) {
    }

    private static final String COLUMNS = "id, job_name, trigger_type, status, started_at, finished_at, duration_ms, "
            + "processed_count, failed_count, error_message, triggered_by";

    private final JdbcTemplate jdbc;

    public JobRunStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Ghi dòng RUNNING và trả về id để cập nhật khi xong. */
    public UUID start(String job, JobTrigger trigger, String actor, Instant startedAt) {
        UUID id = Ids.newUuidV7();
        jdbc.update("INSERT INTO job_run (id, job_name, trigger_type, status, started_at, triggered_by) "
                + "VALUES (?, ?, ?, ?, ?, ?)", id, job, trigger.name(), JobRunStatus.RUNNING.name(),
                Timestamp.from(startedAt), actor);
        return id;
    }

    /** Cập nhật dòng RUNNING khi xong; thời lượng tính từ started_at trong SQL. */
    public void finish(UUID id, JobOutcome outcome, Instant finishedAt) {
        jdbc.update("UPDATE job_run SET status = ?, finished_at = ?, duration_ms = CAST(EXTRACT(EPOCH FROM "
                + "(CAST(? AS timestamptz) - started_at)) * 1000 AS bigint), processed_count = ?, failed_count = ?, "
                + "error_message = ? WHERE id = ?", outcome.status().name(), Timestamp.from(finishedAt),
                Timestamp.from(finishedAt), outcome.processed(), outcome.failed(), outcome.errorMessage(), id);
    }

    /** Ghi một lần chạy đã xong trong một câu lệnh (dùng cho job chạy dày, chỉ khi có việc). Trả về id. */
    public UUID insertCompleted(String job, JobTrigger trigger, String actor, Instant startedAt, Instant finishedAt,
            JobOutcome outcome) {
        UUID id = Ids.newUuidV7();
        jdbc.update("INSERT INTO job_run (id, job_name, trigger_type, status, started_at, finished_at, duration_ms, "
                + "processed_count, failed_count, error_message, triggered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                id, job, trigger.name(), outcome.status().name(), Timestamp.from(startedAt),
                Timestamp.from(finishedAt), Duration.between(startedAt, finishedAt).toMillis(), outcome.processed(),
                outcome.failed(), outcome.errorMessage(), actor);
        return id;
    }

    /**
     * Đánh dấu FAILED các run RUNNING bắt đầu trước {@code startedBefore} (giám sát, run treo). Chỉ đổi dòng còn
     * RUNNING nên không đánh dấu hai lần.
     */
    public List<StuckRun> markStuck(Instant startedBefore, Instant now, String message) {
        return jdbc.query("UPDATE job_run SET status = 'FAILED', finished_at = ?, duration_ms = CAST(EXTRACT(EPOCH "
                + "FROM (CAST(? AS timestamptz) - started_at)) * 1000 AS bigint), error_message = ? "
                + "WHERE status = 'RUNNING' AND started_at < ? RETURNING id, job_name",
                (rs, row) -> new StuckRun(rs.getObject("id", UUID.class), rs.getString("job_name")),
                Timestamp.from(now), Timestamp.from(now), message, Timestamp.from(startedBefore));
    }

    public Optional<JobRunView> find(UUID id) {
        List<JobRunView> rows = jdbc.query("SELECT " + COLUMNS + " FROM job_run WHERE id = ?", JobRunStore::map, id);
        return rows.stream().findFirst();
    }

    public Optional<JobRunView> latest(String job) {
        List<JobRunView> rows = jdbc.query("SELECT " + COLUMNS + " FROM job_run WHERE job_name = ? "
                + "ORDER BY started_at DESC, id DESC LIMIT 1", JobRunStore::map, job);
        return rows.stream().findFirst();
    }

    /**
     * Số lần thất bại liên tiếp tính từ lần gần nhất, tối đa {@code cap}. Lần SKIPPED và RUNNING bị bỏ qua, không
     * làm đứt chuỗi; lần SUCCESS làm đứt chuỗi.
     */
    public int consecutiveFailures(String job, int cap) {
        List<String> statuses = jdbc.queryForList("SELECT status FROM job_run WHERE job_name = ? "
                + "AND status IN ('SUCCESS', 'FAILED') ORDER BY started_at DESC, id DESC LIMIT ?", String.class, job,
                cap);
        int streak = 0;
        for (String status : statuses) {
            if (!JobRunStatus.FAILED.name().equals(status)) {
                break;
            }
            streak++;
        }
        return streak;
    }

    public OffsetPage<JobRunView> history(JobRunQuery query) {
        List<Object> args = new ArrayList<>();
        args.add(query.job());
        StringBuilder where = new StringBuilder("job_name = ?");
        if (query.status() != null) {
            where.append(" AND status = ?");
            args.add(query.status().name());
        }
        if (query.from() != null) {
            where.append(" AND started_at >= ?");
            args.add(Timestamp.from(query.from()));
        }
        if (query.to() != null) {
            where.append(" AND started_at < ?");
            args.add(Timestamp.from(query.to()));
        }
        long total = jdbc.queryForObject("SELECT count(*) FROM job_run WHERE " + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(query.size());
        pageArgs.add((long) query.page() * query.size());
        List<JobRunView> items = jdbc.query("SELECT " + COLUMNS + " FROM job_run WHERE " + where
                + " ORDER BY started_at DESC, id DESC LIMIT ? OFFSET ?", JobRunStore::map, pageArgs.toArray());
        return new OffsetPage<>(items, query.page(), query.size(), total);
    }

    /** Có dòng RUNNING bắt đầu sau {@code since} không. Dòng cũ hơn coi như bị bỏ dở (tiến trình đã chết). */
    public boolean activeRunExists(String job, Instant since) {
        Long count = jdbc.queryForObject("SELECT count(*) FROM job_run WHERE job_name = ? AND status = 'RUNNING' "
                + "AND started_at > ?", Long.class, job, Timestamp.from(since));
        return count != null && count > 0;
    }

    /** Khóa ShedLock còn hiệu lực theo giờ của cơ sở dữ liệu (cùng cách ShedLock ghi lock_until). */
    public boolean lockHeld(String lockName) {
        Long count = jdbc.queryForObject("SELECT count(*) FROM shedlock WHERE name = ? AND lock_until > now()",
                Long.class, lockName);
        return count != null && count > 0;
    }

    private static JobRunView map(ResultSet rs, int row) throws SQLException {
        return new JobRunView(rs.getObject("id", UUID.class), rs.getString("job_name"),
                rs.getString("trigger_type"), rs.getString("status"),
                rs.getTimestamp("started_at").toInstant(),
                rs.getTimestamp("finished_at") == null ? null : rs.getTimestamp("finished_at").toInstant(),
                rs.getObject("duration_ms", Long.class), rs.getObject("processed_count", Integer.class),
                rs.getObject("failed_count", Integer.class), rs.getString("error_message"),
                rs.getString("triggered_by"));
    }
}
