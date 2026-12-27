package vn.xnk.finance.reminder;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Dấu nhắc nợ đã gửi (account_item_reminder). Gọi trong cùng giao dịch với việc phát sự kiện. */
@Component
public class AccountItemReminderStore {

    private final JdbcTemplate jdbc;

    public AccountItemReminderStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** @return {@code true} nếu lần nhắc này chưa gửi và vừa được đánh dấu */
    boolean markSent(UUID accountItemId, DebtReminderPolicy.Reminder reminder) {
        return jdbc.update("INSERT INTO account_item_reminder (account_item_id, kind, reference_date) VALUES (?, ?, ?) "
                + "ON CONFLICT DO NOTHING", accountItemId, reminder.kind().name(), reminder.referenceDate()) == 1;
    }

    /** Xóa dấu của một khoản khi đổi hạn: hạn mới có chuỗi nhắc riêng, kể cả khi mốc trùng với mốc cũ. */
    public void deleteForItem(UUID accountItemId) {
        jdbc.update("DELETE FROM account_item_reminder WHERE account_item_id = ?", accountItemId);
    }
}
