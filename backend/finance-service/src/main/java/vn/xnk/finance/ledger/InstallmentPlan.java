package vn.xnk.finance.ledger;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Currency;
import java.util.List;

/**
 * Chia giá trị đơn thành các đợt thanh toán (thiết kế F1). Mỗi đợt làm tròn HALF_UP tới đơn vị nhỏ nhất của đồng tiền để trả
 * được trên thực tế (VND, JPY không số lẻ; USD, EUR 2 số lẻ), đợt cuối nhận phần còn lại nên
 * tổng các đợt luôn đúng bằng giá trị đơn. Đợt làm tròn về 0, hoặc lấy hết phần còn lại do làm tròn lên, được gộp vào
 * đợt cuối: mọi đợt đều lớn hơn 0 khi giá trị đơn lớn hơn 0.
 */
public final class InstallmentPlan {

    private static final int DEFAULT_SCALE = 2;
    private static final int PERCENT_SHIFT = 2;

    /** Một dòng điều khoản thanh toán của hợp đồng, mang theo trong order.approved. */
    public record Term(BigDecimal percent, DueTrigger trigger, int days) {
    }

    /** Một đợt. Không có điều khoản thì trigger, days, dueDate trống. */
    public record Installment(int no, int count, BigDecimal amount, DueTrigger trigger, Integer days,
            LocalDate dueDate) {
    }

    private InstallmentPlan() {
    }

    public static List<Installment> split(BigDecimal total, String currency, List<Term> terms,
            LocalDate orderDate) {
        if (terms.isEmpty()) {
            return List.of(new Installment(1, 1, total, null, null, null));
        }
        int scale = minorUnitScale(currency);
        List<Term> kept = new ArrayList<>();
        List<BigDecimal> amounts = new ArrayList<>();
        BigDecimal remaining = total;
        for (Term term : terms.subList(0, terms.size() - 1)) {
            BigDecimal amount = total.multiply(term.percent()).movePointLeft(PERCENT_SHIFT)
                    .setScale(scale, RoundingMode.HALF_UP);
            if (amount.signum() <= 0 || amount.compareTo(remaining) >= 0) {
                continue;
            }
            kept.add(term);
            amounts.add(amount);
            remaining = remaining.subtract(amount);
        }
        kept.add(terms.get(terms.size() - 1));
        amounts.add(remaining);

        List<Installment> result = new ArrayList<>();
        for (int i = 0; i < kept.size(); i++) {
            Term term = kept.get(i);
            LocalDate dueDate = term.trigger() == DueTrigger.ORDER_DATE ? orderDate.plusDays(term.days()) : null;
            result.add(new Installment(i + 1, kept.size(), amounts.get(i), term.trigger(), term.days(), dueDate));
        }
        return List.copyOf(result);
    }

    /** Số lẻ của đơn vị tiền nhỏ nhất theo ISO 4217; mã lạ hoặc không có đơn vị nhỏ thì 2. */
    static int minorUnitScale(String currency) {
        try {
            int digits = Currency.getInstance(currency).getDefaultFractionDigits();
            return digits < 0 ? DEFAULT_SCALE : digits;
        } catch (IllegalArgumentException ex) {
            return DEFAULT_SCALE;
        }
    }
}
