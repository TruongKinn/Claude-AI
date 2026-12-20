package vn.xnk.trade.aiapproval;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Band;

/**
 * Truy cập bảng cấu hình, khung giá và nhật ký của AI tự duyệt. Dùng tham số đặt tên, không nối chuỗi vào SQL.
 * Nhật ký chỉ thêm (trigger ở DB chặn sửa và xóa).
 */
@Repository
public class AiApprovalStore {

    public record Config(UUID branchId, boolean enabled, BigDecimal maxOrderAmount, int dailyCap, Instant updatedAt,
            String updatedBy) {
    }

    public record LogRow(UUID id, UUID orderId, String orderNo, long orderVersion, UUID branchId, String outcome,
            String summary, String checks, String decidedBy, Instant decidedAt) {
    }

    public record BandRow(UUID productId, String currency, BigDecimal minPrice, BigDecimal maxPrice, Instant updatedAt,
            String updatedBy) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public AiApprovalStore(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ---- cấu hình theo chi nhánh

    public Optional<Config> config(UUID branchId) {
        return jdbc.query("SELECT * FROM ai_approval_config WHERE branch_id = :branch",
                new MapSqlParameterSource("branch", branchId), (rs, i) -> config(rs)).stream().findFirst();
    }

    public List<Config> configs(Collection<UUID> branchIds) {
        if (branchIds.isEmpty()) {
            return List.of();
        }
        return jdbc.query("SELECT * FROM ai_approval_config WHERE branch_id IN (:branches) ORDER BY branch_id",
                new MapSqlParameterSource("branches", branchIds), (rs, i) -> config(rs));
    }

    public void upsertConfig(UUID branchId, boolean enabled, BigDecimal maxOrderAmount, int dailyCap, String by) {
        jdbc.update("""
                INSERT INTO ai_approval_config (branch_id, enabled, max_order_amount, daily_cap, updated_at, updated_by)
                VALUES (:branch, :enabled, :max, :cap, now(), :by)
                ON CONFLICT (branch_id) DO UPDATE SET enabled = :enabled, max_order_amount = :max,
                    daily_cap = :cap, updated_at = now(), updated_by = :by
                """, new MapSqlParameterSource().addValue("branch", branchId).addValue("enabled", enabled)
                .addValue("max", maxOrderAmount).addValue("cap", dailyCap).addValue("by", by));
    }

    private static Config config(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Config(rs.getObject("branch_id", UUID.class), rs.getBoolean("enabled"),
                rs.getBigDecimal("max_order_amount"), rs.getInt("daily_cap"),
                rs.getTimestamp("updated_at").toInstant(), rs.getString("updated_by"));
    }

    // ---- nhật ký

    public void insertLog(UUID id, UUID orderId, String orderNo, long orderVersion, UUID branchId, String outcome,
            String summary, String checksJson, String decidedBy) {
        jdbc.update("""
                INSERT INTO ai_approval_log (id, order_id, order_no, order_version, branch_id, outcome, summary,
                    checks, decided_by, decided_at)
                VALUES (:id, :order, :no, :version, :branch, :outcome, :summary, :checks, :by, now())
                """, new MapSqlParameterSource().addValue("id", id).addValue("order", orderId).addValue("no", orderNo)
                .addValue("version", orderVersion).addValue("branch", branchId).addValue("outcome", outcome)
                .addValue("summary", summary).addValue("checks", checksJson).addValue("by", decidedBy));
    }

    /** Số đơn AI đã duyệt trong chi nhánh kể từ {@code since}, không kể đơn đã bị hủy duyệt. */
    public int approvedSince(UUID branchId, Instant since) {
        Integer n = jdbc.queryForObject("""
                SELECT count(*) FROM ai_approval_log
                WHERE branch_id = :branch AND outcome = 'APPROVED' AND decided_at >= :since
                """, new MapSqlParameterSource("branch", branchId).addValue("since", Timestamp.from(since)),
                Integer.class);
        return n == null ? 0 : n;
    }

    public boolean hasSkipSince(UUID orderId, long orderVersion, Instant since) {
        Integer n = jdbc.queryForObject("""
                SELECT count(*) FROM ai_approval_log
                WHERE order_id = :order AND order_version = :version AND outcome = 'SKIPPED' AND decided_at >= :since
                """, new MapSqlParameterSource("order", orderId).addValue("version", orderVersion)
                .addValue("since", Timestamp.from(since)), Integer.class);
        return n != null && n > 0;
    }

    /** Đơn chờ duyệt chưa có bản ghi bỏ qua gần đây cho đúng phiên bản hiện tại. Cũ nhất trước. */
    public List<UUID> candidateOrderIds(Instant skipSince, int limit) {
        return jdbc.query("""
                SELECT o.id FROM trade_order o
                WHERE o.status = 'SUBMITTED'
                  AND NOT EXISTS (SELECT 1 FROM ai_approval_log l
                                  WHERE l.order_id = o.id AND l.order_version = o.version
                                    AND l.outcome = 'SKIPPED' AND l.decided_at >= :since)
                ORDER BY o.id
                LIMIT :limit
                """, new MapSqlParameterSource("since", Timestamp.from(skipSince)).addValue("limit", limit),
                (rs, i) -> rs.getObject("id", UUID.class));
    }

    /** Mới nhất trước. {@code before} là id bản ghi cuối của trang trước (UUIDv7 tăng theo thời gian). */
    public List<LogRow> listLog(Collection<UUID> branchIds, String outcome, UUID before, int limitPlusOne) {
        if (branchIds.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource p = new MapSqlParameterSource("branches", branchIds).addValue("limit", limitPlusOne);
        StringBuilder sql = new StringBuilder("SELECT * FROM ai_approval_log WHERE branch_id IN (:branches)");
        if (outcome != null) {
            sql.append(" AND outcome = :outcome");
            p.addValue("outcome", outcome);
        }
        if (before != null) {
            sql.append(" AND id < :before");
            p.addValue("before", before);
        }
        sql.append(" ORDER BY id DESC LIMIT :limit");
        return jdbc.query(sql.toString(), p, (rs, i) -> new LogRow(rs.getObject("id", UUID.class),
                rs.getObject("order_id", UUID.class), rs.getString("order_no"), rs.getLong("order_version"),
                rs.getObject("branch_id", UUID.class), rs.getString("outcome"), rs.getString("summary"),
                rs.getString("checks"), rs.getString("decided_by"), rs.getTimestamp("decided_at").toInstant()));
    }

    // ---- khung giá

    public Map<UUID, Band> bandsFor(Collection<UUID> productIds, String currency) {
        Map<UUID, Band> out = new HashMap<>();
        if (productIds.isEmpty()) {
            return out;
        }
        jdbc.query("""
                SELECT product_id, min_price, max_price FROM product_price_band
                WHERE product_id IN (:products) AND currency = :currency
                """, new MapSqlParameterSource("products", productIds).addValue("currency", currency), rs -> {
            out.put(rs.getObject("product_id", UUID.class),
                    new Band(rs.getBigDecimal("min_price"), rs.getBigDecimal("max_price")));
        });
        return out;
    }

    /** Sắp theo (product_id, currency). {@code after} là khóa của dòng cuối trang trước, dạng {@code uuid|CUR}. */
    public List<BandRow> listBands(UUID afterProduct, String afterCurrency, int limitPlusOne) {
        MapSqlParameterSource p = new MapSqlParameterSource("limit", limitPlusOne);
        String where = "";
        if (afterProduct != null) {
            where = "WHERE (product_id, currency) > (:product, :currency)";
            p.addValue("product", afterProduct).addValue("currency", afterCurrency);
        }
        return jdbc.query("SELECT * FROM product_price_band " + where + " ORDER BY product_id, currency LIMIT :limit",
                p, (rs, i) -> new BandRow(rs.getObject("product_id", UUID.class), rs.getString("currency").trim(),
                        rs.getBigDecimal("min_price"), rs.getBigDecimal("max_price"),
                        rs.getTimestamp("updated_at").toInstant(), rs.getString("updated_by")));
    }

    public void upsertBand(UUID productId, String currency, BigDecimal min, BigDecimal max, String by) {
        jdbc.update("""
                INSERT INTO product_price_band (product_id, currency, min_price, max_price, updated_at, updated_by)
                VALUES (:product, :currency, :min, :max, now(), :by)
                ON CONFLICT (product_id, currency) DO UPDATE SET min_price = :min, max_price = :max,
                    updated_at = now(), updated_by = :by
                """, new MapSqlParameterSource().addValue("product", productId).addValue("currency", currency)
                .addValue("min", min).addValue("max", max).addValue("by", by));
    }

    public boolean deleteBand(UUID productId, String currency) {
        return jdbc.update("DELETE FROM product_price_band WHERE product_id = :product AND currency = :currency",
                new MapSqlParameterSource("product", productId).addValue("currency", currency)) > 0;
    }
}
