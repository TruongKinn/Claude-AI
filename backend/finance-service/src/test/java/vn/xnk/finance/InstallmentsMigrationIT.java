package vn.xnk.finance;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** V1001 trên dữ liệu cũ: công nợ thành đợt 1/1, ngày đơn suy từ công nợ. Chạy trong schema riêng rồi xóa. */
class InstallmentsMigrationIT extends FinanceIntegrationTest {

    @Autowired
    private DataSource dataSource;

    @Test
    void oldRowsBecomeSingleInstallmentsAndGetTheirOrderDate() {
        String schema = "finance_mig_" + suffix();
        UUID order = UUID.randomUUID();
        UUID withoutItem = UUID.randomUUID();
        try {
            migrate(schema, "1000");
            for (UUID id : new UUID[] {order, withoutItem}) {
                jdbc.update("INSERT INTO " + schema + ".ref_order (id, no, partner_id, branch_id, currency, direction, "
                        + "status) VALUES (?, 'DH', ?, ?, 'VND', 'EXPORT', 'APPROVED')", id, order, order);
            }
            jdbc.update("INSERT INTO " + schema + ".account_item (id, kind, partner_id, branch_id, order_id, currency, "
                    + "original_amount, outstanding_amount, txn_date, status) VALUES (?, 'AR', ?, ?, ?, 'VND', '1', '1', "
                    + "DATE '2026-01-05', 'OPEN')", UUID.randomUUID(), order, order, order);

            migrate(schema, "latest");

            assertThat(orderDate(schema, order)).isEqualTo(LocalDate.of(2026, 1, 5));
            assertThat(orderDate(schema, withoutItem)).isNull();
            assertThat(count("SELECT COUNT(*) FROM " + schema + ".account_item WHERE installment_no = 1 "
                    + "AND installment_count = 1 AND due_trigger IS NULL")).isEqualTo(1L);
        } finally {
            jdbc.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        }
    }

    private LocalDate orderDate(String schema, UUID id) {
        return jdbc.queryForObject("SELECT order_date FROM " + schema + ".ref_order WHERE id = ?", LocalDate.class, id);
    }

    private void migrate(String schema, String target) {
        Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema)
                .locations("classpath:db/common", "classpath:db/migration").target(target).load().migrate();
    }
}
