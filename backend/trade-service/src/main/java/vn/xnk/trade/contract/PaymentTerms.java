package vn.xnk.trade.contract;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.trade.contract.ContractDtos.PaymentTermDto;

/**
 * Quy tắc điều khoản thanh toán (thiết kế F1): 0 đến 10 dòng, mỗi dòng lớn hơn 0 và tối đa 2 số lẻ, tổng đúng 100,
 * số ngày 0 đến 365. Sai thì {@code VALIDATION_ERROR} gắn vào trường {@code paymentTerms}.
 */
public final class PaymentTerms {

    static final int MAX_ROWS = 10;
    static final int MAX_DAYS = 365;
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final Pattern PERCENT = Pattern.compile("^\\d{1,3}(\\.\\d{1,2})?$");

    private PaymentTerms() {
    }

    public static List<PaymentTerm> parse(List<PaymentTermDto> rows) {
        if (rows == null || rows.isEmpty()) {
            return List.of();
        }
        if (rows.size() > MAX_ROWS) {
            throw invalid("Tối đa " + MAX_ROWS + " dòng điều khoản thanh toán");
        }
        List<PaymentTerm> terms = new ArrayList<>();
        BigDecimal sum = BigDecimal.ZERO;
        for (int i = 0; i < rows.size(); i++) {
            PaymentTerm term = parseRow(rows.get(i), i + 1);
            sum = sum.add(term.percent());
            terms.add(term);
        }
        if (sum.compareTo(HUNDRED) != 0) {
            throw invalid("Tổng tỷ lệ các dòng phải đúng 100, hiện là " + sum.toPlainString());
        }
        return List.copyOf(terms);
    }

    public static List<PaymentTermDto> view(List<PaymentTerm> terms) {
        return terms.stream()
                .map(t -> new PaymentTermDto(t.percent().toPlainString(), t.trigger(), t.days()))
                .toList();
    }

    /** Dạng {@code paymentTerms} trong order.approved (contracts/events.md). */
    public static List<Map<String, Object>> payload(List<PaymentTerm> terms) {
        return terms.stream()
                .map(t -> Map.<String, Object>of("percent", t.percent().toPlainString(),
                        "trigger", t.trigger().name(), "days", t.days()))
                .toList();
    }

    private static PaymentTerm parseRow(PaymentTermDto row, int no) {
        if (row == null || row.percent() == null || row.trigger() == null || row.days() == null) {
            throw invalid("Dòng " + no + ": thiếu tỷ lệ, mốc tính hoặc số ngày");
        }
        if (!PERCENT.matcher(row.percent()).matches()) {
            throw invalid("Dòng " + no + ": tỷ lệ phải là số có tối đa 2 số lẻ");
        }
        BigDecimal percent = new BigDecimal(row.percent()).setScale(2);
        if (percent.signum() <= 0) {
            throw invalid("Dòng " + no + ": tỷ lệ phải lớn hơn 0");
        }
        if (row.days() < 0 || row.days() > MAX_DAYS) {
            throw invalid("Dòng " + no + ": số ngày phải từ 0 đến " + MAX_DAYS);
        }
        return new PaymentTerm(percent, row.trigger(), row.days());
    }

    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                .withFieldError("paymentTerms", message);
    }
}
