package vn.xnk.common.jobs;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.OffsetPage;

/** Truy cập job_schedule và job_schedule_history (SQL thuần). Các thao tác ghi chạy trong transaction của JobScheduleService. */
@Component
public class JobScheduleStore {

    private final JdbcTemplate jdbc;

    public JobScheduleStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Khóa dòng để sửa đồng thời an toàn (SELECT ... FOR UPDATE). Chỉ gọi trong transaction. */
    public Optional<JobScheduleView> findForUpdate(String job) {
        return jdbc.query("SELECT job_name, cron, time_zone, enabled, updated_by, updated_at FROM job_schedule "
                + "WHERE job_name = ? FOR UPDATE", JobScheduleStore::map, job).stream().findFirst();
    }

    public Optional<JobScheduleView> find(String job) {
        return jdbc.query("SELECT job_name, cron, time_zone, enabled, updated_by, updated_at FROM job_schedule "
                + "WHERE job_name = ?", JobScheduleStore::map, job).stream().findFirst();
    }

    /** Tạo dòng lịch mặc định nếu chưa có. Không ghi lịch sử: đây là trạng thái khởi tạo, không phải thay đổi. */
    public void insertDefaultIfAbsent(String job, String cron, String timeZone, Instant now) {
        jdbc.update("INSERT INTO job_schedule (job_name, cron, time_zone, enabled, updated_by, updated_at) "
                + "VALUES (?, ?, ?, true, NULL, ?) ON CONFLICT (job_name) DO NOTHING", job, cron, timeZone,
                Timestamp.from(now));
    }

    public void update(String job, String cron, String timeZone, boolean enabled, String actor, Instant now) {
        jdbc.update("UPDATE job_schedule SET cron = ?, time_zone = ?, enabled = ?, updated_by = ?, updated_at = ? "
                + "WHERE job_name = ?", cron, timeZone, enabled, actor, Timestamp.from(now), job);
    }

    public void insertChange(JobScheduleChange change) {
        jdbc.update("INSERT INTO job_schedule_history (id, job_name, old_cron, new_cron, old_time_zone, new_time_zone, "
                + "old_enabled, new_enabled, changed_by, changed_at, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                Ids.newUuidV7(), change.jobName(), change.oldCron(), change.newCron(), change.oldTimeZone(),
                change.newTimeZone(), change.oldEnabled(), change.newEnabled(), change.changedBy(),
                Timestamp.from(change.changedAt()), change.reason());
    }

    public OffsetPage<JobScheduleChange> history(String job, int page, int size) {
        long total = jdbc.queryForObject("SELECT count(*) FROM job_schedule_history WHERE job_name = ?", Long.class,
                job);
        List<JobScheduleChange> items = jdbc.query("SELECT id, job_name, old_cron, new_cron, old_time_zone, "
                + "new_time_zone, old_enabled, new_enabled, changed_by, changed_at, reason FROM job_schedule_history "
                + "WHERE job_name = ? ORDER BY changed_at DESC, id DESC LIMIT ? OFFSET ?", JobScheduleStore::mapChange,
                job, size, (long) page * size);
        return new OffsetPage<>(items, page, size, total);
    }

    private static JobScheduleView map(ResultSet rs, int row) throws SQLException {
        return new JobScheduleView(rs.getString("job_name"), rs.getString("cron"), rs.getString("time_zone"),
                rs.getBoolean("enabled"), rs.getString("updated_by"), rs.getTimestamp("updated_at").toInstant(),
                null, null, null);
    }

    private static JobScheduleChange mapChange(ResultSet rs, int row) throws SQLException {
        return new JobScheduleChange(rs.getObject("id", UUID.class), rs.getString("job_name"),
                rs.getString("old_cron"), rs.getString("new_cron"), rs.getString("old_time_zone"),
                rs.getString("new_time_zone"), (Boolean) rs.getObject("old_enabled"), rs.getBoolean("new_enabled"),
                rs.getString("changed_by"), rs.getTimestamp("changed_at").toInstant(), rs.getString("reason"));
    }
}
