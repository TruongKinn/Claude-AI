package vn.xnk.finance.ledger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.web.servlet.ResultActions;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** Sửa hạn (kiểm toán, trạng thái, phạm vi) và báo cáo tuổi nợ. */
class DueDateAndAgingIT extends FinanceIntegrationTest {

    private final LocalDate today = LocalDate.now(BusinessDates.ZONE);
    private final UUID branch = UUID.randomUUID();
    private final UUID partner = UUID.randomUUID();

    @Test
    void changingTheDueDateIsAuditedWithTheReason() throws Exception {
        UUID item = item("AR", "USD", "10", "PARTIAL", today);
        String token = register(internal(sub(), Set.of("payment:record"), branch));

        setDue(token, item, "{\"dueDate\":\"2026-02-03\",\"reason\":\"Gia hạn theo phụ lục\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dueDate").value("2026-02-03"))
                .andExpect(jsonPath("$.installmentNo").value(1))
                .andExpect(jsonPath("$.installmentCount").value(1));

        assertThat(jdbc.queryForObject("SELECT payload -> 'payload' -> 'after' ->> 'reason' FROM outbox_event "
                + "WHERE event_type = 'audit.entry' AND key = ?", String.class, item.toString()))
                .isEqualTo("Gia hạn theo phụ lục");
        assertThat(jdbc.queryForObject("SELECT payload -> 'payload' -> 'before' ->> 'dueDate' FROM outbox_event "
                + "WHERE event_type = 'audit.entry' AND key = ?", String.class, item.toString()))
                .isEqualTo(today.toString());
    }

    @ParameterizedTest
    @ValueSource(strings = {"SETTLED", "CANCELLED"})
    void closedItemsAreAConflict(String status) throws Exception {
        UUID item = item("AR", "USD", "10", status, null);
        String token = register(internal(sub(), Set.of("payment:record"), branch));

        setDue(token, item, "{\"dueDate\":\"2026-02-03\",\"reason\":\"x\"}").andExpect(status().isConflict());
        assertThat(count("SELECT COUNT(*) FROM outbox_event WHERE key = ?", item.toString())).isZero();
    }

    @Test
    void reasonIsRequiredAndOutOfScopeIsNotFound() throws Exception {
        UUID item = item("AR", "USD", "10", "OPEN", null);
        String token = register(internal(sub(), Set.of("payment:record"), branch));
        String other = register(internal(sub(), Set.of("payment:record"), UUID.randomUUID()));

        setDue(token, item, "{\"dueDate\":\"2026-02-03\",\"reason\":\" \"}").andExpect(status().isUnprocessableEntity());
        setDue(token, item, "{\"reason\":\"x\"}").andExpect(status().isUnprocessableEntity());
        setDue(other, item, "{\"dueDate\":\"2026-02-03\",\"reason\":\"x\"}").andExpect(status().isNotFound());
        assertThat(count("SELECT COUNT(*) FROM account_item WHERE id = ? AND due_date IS NULL", item)).isEqualTo(1L);
    }

    @Test
    void agingSplitsBucketsAndNeverMixesCurrencies() throws Exception {
        item("AR", "USD", "1", "OPEN", today);
        item("AR", "USD", "2", "OPEN", today.minusDays(1));
        item("AR", "USD", "4", "PARTIAL", today.minusDays(30));
        item("AR", "USD", "8", "OPEN", today.minusDays(31));
        item("AR", "USD", "16", "OPEN", today.minusDays(61));
        item("AR", "USD", "32", "OPEN", today.minusDays(91));
        item("AR", "USD", "64", "OPEN", null);
        item("AR", "USD", "128", "SETTLED", today);
        item("AR", "USD", "0", "PARTIAL", today);
        item("AR", "EUR", "5", "OPEN", today);
        item("AP", "USD", "7", "OPEN", today);
        String token = register(internal(sub(), Set.of("finance:view"), branch));

        aging(token, "").andExpect(jsonPath("$.asOf").value(today.toString()))
                .andExpect(jsonPath("$.rows.length()").value(3));
        aging(token, "?kind=AR&currency=USD&partnerId=" + partner + "&branchId=" + branch)
                .andExpect(jsonPath("$.rows.length()").value(1))
                .andExpect(jsonPath("$.rows[0].notDue").value("1.0000"))
                .andExpect(jsonPath("$.rows[0].days1To30").value("6.0000"))
                .andExpect(jsonPath("$.rows[0].days31To60").value("8.0000"))
                .andExpect(jsonPath("$.rows[0].days61To90").value("16.0000"))
                .andExpect(jsonPath("$.rows[0].daysOver90").value("32.0000"))
                .andExpect(jsonPath("$.rows[0].noDueDate").value("64.0000"))
                .andExpect(jsonPath("$.rows[0].total").value("127.0000"));
        // branchId chỉ thu hẹp phạm vi, không mở rộng.
        aging(register(internal(sub(), Set.of("finance:view"), UUID.randomUUID())), "?branchId=" + branch)
                .andExpect(jsonPath("$.rows.length()").value(0));
        mvc.perform(get(API + "/account-items/aging?kind=XX").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    private ResultActions aging(String token, String query) throws Exception {
        return mvc.perform(get(API + "/account-items/aging" + query).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    private ResultActions setDue(String token, UUID item, String body) throws Exception {
        return mvc.perform(put(API + "/account-items/" + item + "/due-date").header("Authorization", "Bearer " + token)
                .contentType("application/json").content(body));
    }

    private UUID item(String kind, String currency, String outstanding, String status, LocalDate dueDate) {
        UUID id = insertAccountItem(kind, partner, branch, null, currency, "1000", outstanding, today, null, status);
        jdbc.update("UPDATE account_item SET due_date = ? WHERE id = ?", dueDate, id);
        return id;
    }
}
