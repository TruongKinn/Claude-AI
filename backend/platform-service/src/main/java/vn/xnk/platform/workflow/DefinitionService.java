package vn.xnk.platform.workflow;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.platform.workflow.definition.DefinitionValidator;
import vn.xnk.platform.workflow.definition.DefinitionValidator.Problem;
import vn.xnk.platform.workflow.definition.NodeDef;
import vn.xnk.platform.workflow.definition.WorkflowDefinition;
import vn.xnk.platform.workflow.sla.BusinessCalendar;

/** Định nghĩa quy trình (nháp, công bố, phiên bản) và lịch làm việc theo nước. */
@Service
public class DefinitionService {

    public record DefinitionView(UUID id, String key, Integer version, String status, Instant publishedAt,
            WorkflowDefinition definition) {
    }

    public record CalendarWrite(LocalTime open, LocalTime close, Set<Integer> workdays, Set<LocalDate> holidays) {
    }

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final MasterRefClient master;
    private final DefinitionValidator validator = new DefinitionValidator(knownPermissions());

    public DefinitionService(JdbcTemplate jdbc, ObjectMapper json, MasterRefClient master) {
        this.jdbc = jdbc;
        this.json = json;
        this.master = master;
    }

    @Transactional
    public DefinitionView create(WorkflowDefinition definition, UUID actor) {
        check(validator.validate(definition));
        UUID id = Ids.newUuidV7();
        jdbc.update("INSERT INTO platform.workflow_definition (id, wf_key, status, body, created_by, created_at) "
                        + "VALUES (?, ?, 'DRAFT', ?::jsonb, ?, ?)",
                id, definition.key(), json.writeValueAsString(definition), actor, Timestamp.from(Instant.now()));
        return get(id);
    }

    /** Công bố: kiểm lại định nghĩa và chi nhánh, cấp phiên bản kế tiếp. Đã công bố thì không sửa được nữa. */
    @Transactional
    public DefinitionView publish(UUID id) {
        DefinitionView draft = get(id);
        if (!"DRAFT".equals(draft.status())) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Định nghĩa đã công bố");
        }
        check(validator.validate(draft.definition()));
        checkBranches(draft.definition());
        // Khóa theo key để hai lần công bố đồng thời không lấy trùng phiên bản.
        jdbc.query("SELECT pg_advisory_xact_lock(hashtext(?))", rs -> null, "workflow:" + draft.key());
        int updated = jdbc.update("""
                UPDATE platform.workflow_definition SET status = 'PUBLISHED', published_at = ?,
                    version = (SELECT COALESCE(MAX(version), 0) + 1 FROM platform.workflow_definition WHERE wf_key = ?)
                WHERE id = ? AND status = 'DRAFT'
                """, Timestamp.from(Instant.now()), draft.key(), id);
        if (updated == 0) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Định nghĩa đã công bố");
        }
        return get(id);
    }

    public DefinitionView get(UUID id) {
        return jdbc.query("SELECT * FROM platform.workflow_definition WHERE id = ?", mapper(), id).stream()
                .findFirst()
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy định nghĩa quy trình"));
    }

    public OffsetPage<DefinitionView> list(int page, int size) {
        Long total = jdbc.queryForObject("SELECT count(*) FROM platform.workflow_definition", Long.class);
        List<DefinitionView> items = jdbc.query(
                "SELECT * FROM platform.workflow_definition ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                mapper(), size, (long) page * size);
        return new OffsetPage<>(items, page, size, total == null ? 0 : total);
    }

    /** Bản công bố mới nhất có điều kiện khởi động khớp. */
    /** Thời điểm công bố đầu tiên cho một loại đơn; chỉ gọi khi đã có bản công bố. */
    Instant firstPublishedAt(String direction, String partnerCountry) {
        return jdbc.queryForObject("""
                SELECT min(published_at) FROM platform.workflow_definition
                WHERE status = 'PUBLISHED' AND body -> 'trigger' ->> 'direction' = ?
                  AND body -> 'trigger' ->> 'partnerCountry' = ?
                """, java.sql.Timestamp.class, direction, partnerCountry).toInstant();
    }

    Optional<DefinitionView> latestPublished(String direction, String partnerCountry) {
        return jdbc.query("""
                SELECT * FROM platform.workflow_definition
                WHERE status = 'PUBLISHED' AND body -> 'trigger' ->> 'direction' = ?
                  AND body -> 'trigger' ->> 'partnerCountry' = ?
                ORDER BY published_at DESC, version DESC LIMIT 1
                """, mapper(), direction, partnerCountry).stream().findFirst();
    }

    @Transactional
    public void putCalendar(String country, CalendarWrite cmd) {
        if (!country.matches("[A-Z]{2}") || cmd.open() == null || cmd.close() == null
                || !cmd.open().isBefore(cmd.close()) || cmd.workdays() == null || cmd.workdays().isEmpty()
                || cmd.workdays().stream().anyMatch(d -> d == null || d < 1 || d > 7)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Lịch làm việc không hợp lệ");
        }
        String days = cmd.workdays().stream().sorted().map(String::valueOf).collect(Collectors.joining(","));
        jdbc.update("""
                INSERT INTO platform.business_calendar (country, open_time, close_time, workdays) VALUES (?, ?, ?, ?)
                ON CONFLICT (country) DO UPDATE SET open_time = EXCLUDED.open_time,
                    close_time = EXCLUDED.close_time, workdays = EXCLUDED.workdays
                """, country, cmd.open(), cmd.close(), days);
        jdbc.update("DELETE FROM platform.holiday WHERE country = ?", country);
        if (cmd.holidays() != null) {
            cmd.holidays().forEach(day -> jdbc.update(
                    "INSERT INTO platform.holiday (country, day) VALUES (?, ?)", country, day));
        }
    }

    /** Lịch của nước, theo múi giờ chi nhánh. Chưa khai báo thì thứ Hai đến thứ Sáu, 08:00–17:00. */
    BusinessCalendar calendar(String country, ZoneId zone) {
        Set<LocalDate> holidays = new java.util.HashSet<>(jdbc.query(
                "SELECT day FROM platform.holiday WHERE country = ?",
                (rs, n) -> rs.getObject("day", LocalDate.class), country));
        return jdbc.query("SELECT open_time, close_time, workdays FROM platform.business_calendar WHERE country = ?",
                        (rs, n) -> new BusinessCalendar(zone, rs.getObject("open_time", LocalTime.class),
                                rs.getObject("close_time", LocalTime.class), days(rs.getString("workdays")),
                                holidays), country)
                .stream().findFirst()
                .orElseGet(() -> new BusinessCalendar(zone, LocalTime.of(8, 0), LocalTime.of(17, 0),
                        days("1,2,3,4,5"), holidays));
    }

    private static Set<DayOfWeek> days(String csv) {
        return java.util.Arrays.stream(csv.split(",")).map(d -> DayOfWeek.of(Integer.parseInt(d)))
                .collect(Collectors.toSet());
    }

    private void checkBranches(WorkflowDefinition d) {
        if (d.branches().isEmpty()) {
            return;
        }
        List<MasterRefClient.BranchRef> known = master.branches();
        List<Problem> problems = new ArrayList<>();
        for (Map.Entry<String, String> entry : d.branches().entrySet()) {
            boolean exists = known.stream().anyMatch(b -> b.code().equals(entry.getValue())
                    && b.countryCode().equals(entry.getKey()));
            if (!exists) {
                d.nodes().stream().filter(n -> n.market().equals(entry.getKey())).map(NodeDef::id)
                        .forEach(n -> problems.add(new Problem(n, "UNKNOWN_BRANCH")));
            }
        }
        check(problems);
    }

    private static void check(List<Problem> problems) {
        if (problems.isEmpty()) {
            return;
        }
        ApiException error = new ApiException(ErrorCode.VALIDATION_ERROR, "Định nghĩa quy trình không hợp lệ");
        problems.forEach(p -> error.withFieldError(p.nodeId() == null ? "nodes" : "nodes." + p.nodeId(), p.code()));
        throw error;
    }

    private RowMapper<DefinitionView> mapper() {
        return (rs, n) -> {
            Timestamp published = rs.getTimestamp("published_at");
            return new DefinitionView(rs.getObject("id", UUID.class), rs.getString("wf_key"),
                    rs.getObject("version", Integer.class), rs.getString("status"),
                    published == null ? null : published.toInstant(),
                    json.readValue(rs.getString("body"), WorkflowDefinition.class));
        };
    }

    /** Mã quyền hợp lệ lấy từ cùng tệp ma trận quyền mà master dùng để gieo dữ liệu. */
    @SuppressWarnings("unchecked")
    private static Set<String> knownPermissions() {
        try (InputStream in = DefinitionService.class.getResourceAsStream("/authz/permission-matrix.yaml")) {
            Map<String, Object> root = new Yaml().load(in);
            return ((List<Map<String, Object>>) root.get("permissions")).stream()
                    .map(p -> (String) p.get("code"))
                    .collect(Collectors.toCollection(LinkedHashSet::new));
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }
}
