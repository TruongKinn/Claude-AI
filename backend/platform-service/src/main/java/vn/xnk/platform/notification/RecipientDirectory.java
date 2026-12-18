package vn.xnk.platform.notification;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;

/**
 * Bản sao phạm vi người dùng và người lập chứng từ để chọn người nhận thông báo (FR-027). Không gọi service khác
 * khi xử lý sự kiện: mọi thông tin cần thiết đã có trong bảng platform.
 */
@Component
public class RecipientDirectory {

    /** Một người nhận khả dĩ. {@code email} và {@code locale} lấy từ sự kiện user.scope_changed nếu có. */
    public record Recipient(UUID userId, String keycloakSub, Realm realm, UUID partnerId, Set<UUID> branchIds,
            Set<String> permissions, String email, String locale) {
    }

    /** Người lập chứng từ đã nộp (document.submitted). */
    public record Submission(UUID documentId, UUID submittedBy, UUID partnerId, UUID branchId) {
    }

    private static final String SELECT_RECIPIENT = """
            SELECT user_id, keycloak_sub, realm, partner_id, branch_ids::text AS branch_ids,
                   permissions::text AS permissions, email, locale
            FROM platform.notification_recipient
            """;

    private final JdbcTemplate jdbc;

    public RecipientDirectory(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Cập nhật phạm vi từ AccessContext của master. Email và ngôn ngữ giữ nguyên nếu sự kiện không mang.*/
    public void upsertScope(AccessContext ctx, String keycloakSub, String email, String locale) {
        jdbc.update("""
                INSERT INTO platform.notification_recipient
                    (user_id, keycloak_sub, realm, partner_id, branch_ids, permissions, email, locale, updated_at)
                VALUES (?, ?, ?, ?, ?::uuid[], ?::text[], ?, COALESCE(?, 'vi'), now())
                ON CONFLICT (user_id) DO UPDATE SET
                    keycloak_sub = EXCLUDED.keycloak_sub,
                    realm = EXCLUDED.realm,
                    partner_id = EXCLUDED.partner_id,
                    branch_ids = EXCLUDED.branch_ids,
                    permissions = EXCLUDED.permissions,
                    email = COALESCE(EXCLUDED.email, platform.notification_recipient.email),
                    locale = COALESCE(?, platform.notification_recipient.locale),
                    updated_at = now()
                """, ctx.userId(), keycloakSub, ctx.realm().name(),
                ctx.partnerIds().isEmpty() ? null : ctx.partnerIds().iterator().next(),
                toArray(ctx.branchIds()), toArray(ctx.permissions()), email, locale, locale);
    }

    /** Người nội bộ có permission và thuộc chi nhánh; {@code branchId = null} nghĩa là không lọc chi nhánh. */
    public List<Recipient> internalWith(String permission, UUID branchId, boolean branchScoped) {
        if (branchScoped && branchId == null) {
            return List.of();
        }
        String sql = SELECT_RECIPIENT + """
                WHERE realm = 'INTERNAL' AND ? = ANY(permissions)
                """ + (branchScoped ? " AND ?::uuid = ANY(branch_ids)" : "");
        return branchScoped
                ? jdbc.query(sql, (rs, n) -> map(rs), permission, branchId)
                : jdbc.query(sql, (rs, n) -> map(rs), permission);
    }

    /** Người dùng cổng đối tác có permission và thuộc đúng đối tác. */
    public List<Recipient> partnerWith(String permission, UUID partnerId) {
        if (partnerId == null) {
            return List.of();
        }
        return jdbc.query(SELECT_RECIPIENT + """
                WHERE realm = 'PARTNER' AND partner_id = ? AND ? = ANY(permissions)
                """, (rs, n) -> map(rs), partnerId, permission);
    }

    public Optional<Recipient> findByUserId(UUID userId) {
        return jdbc.query(SELECT_RECIPIENT + " WHERE user_id = ?", (rs, n) -> map(rs), userId)
                .stream().findFirst();
    }

    public void rememberSubmission(UUID documentId, UUID submittedBy, UUID partnerId, UUID branchId) {
        jdbc.update("""
                INSERT INTO platform.document_context (document_id, submitted_by, partner_id, branch_id, updated_at)
                VALUES (?, ?, ?, ?, now())
                ON CONFLICT (document_id) DO UPDATE SET submitted_by = EXCLUDED.submitted_by,
                    partner_id = EXCLUDED.partner_id, branch_id = EXCLUDED.branch_id, updated_at = now()
                """, documentId, submittedBy, partnerId, branchId);
    }

    public Optional<Submission> submissionOf(UUID documentId) {
        return jdbc.query("""
                SELECT document_id, submitted_by, partner_id, branch_id FROM platform.document_context
                WHERE document_id = ?
                """, (rs, n) -> new Submission(rs.getObject("document_id", UUID.class),
                rs.getObject("submitted_by", UUID.class), rs.getObject("partner_id", UUID.class),
                rs.getObject("branch_id", UUID.class)), documentId).stream().findFirst();
    }

    private static Recipient map(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Recipient(
                rs.getObject("user_id", UUID.class),
                rs.getString("keycloak_sub"),
                Realm.valueOf(rs.getString("realm")),
                rs.getObject("partner_id", UUID.class),
                parseUuids(rs.getString("branch_ids")),
                parseWords(rs.getString("permissions")),
                rs.getString("email"),
                rs.getString("locale"));
    }

    static Set<UUID> parseUuids(String arrayText) {
        return parseWords(arrayText).stream().map(UUID::fromString).collect(Collectors.toSet());
    }

    static Set<String> parseWords(String arrayText) {
        String inner = arrayText == null ? "" : arrayText.replace("{", "").replace("}", "").trim();
        if (inner.isEmpty()) {
            return Set.of();
        }
        return Arrays.stream(inner.split(",")).map(String::trim).collect(Collectors.toSet());
    }

    private static String toArray(Set<?> values) {
        return "{" + values.stream().map(Object::toString).collect(Collectors.joining(",")) + "}";
    }
}
