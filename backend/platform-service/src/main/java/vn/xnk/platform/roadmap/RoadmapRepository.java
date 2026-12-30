package vn.xnk.platform.roadmap;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class RoadmapRepository {

    private static final RowMapper<RoadmapItem> MAPPER = (rs, i) -> new RoadmapItem(
            rs.getString("code"), rs.getInt("phase_no"), rs.getString("phase_name"), rs.getInt("batch_no"),
            rs.getString("batch_name"), rs.getString("title"), rs.getInt("position"),
            RoadmapStatus.valueOf(rs.getString("status")), rs.getString("agent"), rs.getString("note"),
            rs.getTimestamp("updated_at").toInstant(), split(rs.getString("services")), rs.getString("criteria"),
            rs.getString("files"));

    private static List<String> split(String value) {
        return value == null || value.isEmpty() ? List.of() : List.of(value.split(","));
    }

    private final JdbcTemplate jdbc;

    public RoadmapRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<RoadmapItem> findAll() {
        return jdbc.query("SELECT * FROM platform.roadmap_item ORDER BY phase_no, batch_no, position, code", MAPPER);
    }

    /** Khóa dòng tới hết transaction để hai lần cập nhật không đè nhau. */
    public Optional<RoadmapItem> lock(String code) {
        return jdbc.query("SELECT * FROM platform.roadmap_item WHERE code = ? FOR UPDATE", MAPPER, code)
                .stream().findFirst();
    }

    public boolean hasOpenItemBefore(int phaseNo, int batchNo) {
        Boolean open = jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM platform.roadmap_item
                    WHERE (phase_no, batch_no) < (?, ?) AND status <> 'DONE')
                """, Boolean.class, phaseNo, batchNo);
        return Boolean.TRUE.equals(open);
    }

    /** Thêm việc mới (TODO) hoặc sửa cấu trúc; giữ nguyên trạng thái của việc đã có. */
    public void upsertPlan(RoadmapController.PlanItem item, int position) {
        jdbc.update("""
                INSERT INTO platform.roadmap_item
                    (code, phase_no, phase_name, batch_no, batch_name, title, position,
                     services, criteria)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (code) DO UPDATE SET phase_no = EXCLUDED.phase_no, phase_name = EXCLUDED.phase_name,
                    batch_no = EXCLUDED.batch_no, batch_name = EXCLUDED.batch_name, title = EXCLUDED.title,
                    position = EXCLUDED.position, services = EXCLUDED.services, criteria = EXCLUDED.criteria
                """, item.code(), item.phaseNo(), item.phaseName(), item.batchNo(), item.batchName(),
                item.title(), position, item.services() == null ? "" : String.join(",", item.services()),
                item.criteria());
    }

    public void delete(String code) {
        jdbc.update("DELETE FROM platform.roadmap_item WHERE code = ?", code);
    }

    public void updateStatus(String code, RoadmapStatus status, String agent, String note,
            String files) {
        jdbc.update("""
                UPDATE platform.roadmap_item SET status = ?, agent = ?, note = ?, files = COALESCE(?, files), updated_at = now() WHERE code = ?
                """, status.name(), agent, note, files, code);
    }
}
