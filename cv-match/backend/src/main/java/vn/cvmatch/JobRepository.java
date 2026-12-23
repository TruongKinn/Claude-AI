package vn.cvmatch;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JobRepository {
    private final JdbcClient jdbc;

    public JobRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Trả false nếu nội dung này đã có. */
    boolean insert(JobPosting job, String hash) {
        return jdbc.sql("insert into job_posting (id, title, content, content_hash, created_at) "
                        + "values (?, ?, ?, ?, ?) on conflict (content_hash) do nothing")
                .params(job.id(), job.title(), job.content(), hash, Timestamp.from(job.createdAt()))
                .update() == 1;
    }

    Optional<JobPosting> findByHash(String hash) {
        return jdbc.sql("select * from job_posting where content_hash = ?").param(hash)
                .query(JobRepository::map).optional();
    }

    List<JobPosting> findAll() {
        return jdbc.sql("select * from job_posting order by created_at desc").query(JobRepository::map).list();
    }

    boolean delete(UUID id) {
        return jdbc.sql("delete from job_posting where id = ?").param(id).update() == 1;
    }

    private static JobPosting map(ResultSet row, int n) throws SQLException {
        return new JobPosting(row.getObject("id", UUID.class), row.getString("title"), row.getString("content"),
                row.getTimestamp("created_at").toInstant());
    }
}
