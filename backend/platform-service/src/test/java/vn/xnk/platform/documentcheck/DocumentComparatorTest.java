package vn.xnk.platform.documentcheck;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import vn.xnk.platform.documentcheck.CheckTypes.Code;
import vn.xnk.platform.documentcheck.CheckTypes.ExtractedLine;
import vn.xnk.platform.documentcheck.CheckTypes.Extraction;
import vn.xnk.platform.documentcheck.CheckTypes.Finding;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;
import vn.xnk.platform.documentcheck.CheckTypes.OrderData;
import vn.xnk.platform.documentcheck.CheckTypes.OrderLine;
import vn.xnk.platform.documentcheck.CheckTypes.Outcome;
import vn.xnk.platform.documentcheck.CheckTypes.Result;
import vn.xnk.platform.documentcheck.CheckTypes.Severity;

class DocumentComparatorTest {

    private static final OrderData ORDER = order("1500", item("CF-01", "Cà phê hạt", "100", "12.5", "1250"),
            item("TEA-02", "Trà đen", "50", "5", "250"));

    private static OrderLine item(String sku, String name, String quantity, String price, String total) {
        return new OrderLine(sku, name, new BigDecimal(quantity), new BigDecimal(price), new BigDecimal(total));
    }

    private static OrderData order(String total, OrderLine... lines) {
        return new OrderData("USD", new BigDecimal(total), List.of(lines));
    }

    private static ExtractedLine line(String sku, String description, String quantity, String price, String total) {
        return new ExtractedLine(description, sku, quantity, price, total);
    }

    private static final ExtractedLine COFFEE = line("CF-01", null, "100", "12.50", "1,250.00");
    private static final ExtractedLine TEA = line("TEA-02", null, "50", "5.00", "250.00");

    private static Outcome invoice(String currency, String total, ExtractedLine... lines) {
        return DocumentComparator.compare(Kind.COMMERCIAL_INVOICE,
                new Extraction("INV-1", currency, total, List.of(lines)), ORDER, null);
    }

    private static Outcome invoice(ExtractedLine... lines) {
        return invoice("USD", "1,500.00", lines);
    }

    private static void only(Outcome outcome, Result result, Severity severity, Code code, String field) {
        assertThat(outcome.result()).isEqualTo(result);
        assertThat(outcome.findings()).singleElement().satisfies(f -> {
            assertThat(f.severity()).isEqualTo(severity);
            assertThat(f.code()).isEqualTo(code);
            assertThat(f.field()).isEqualTo(field);
            assertThat(f.message()).isNotBlank();
        });
    }

    @Test
    void khớpHoànToàn() {
        Outcome outcome = invoice(COFFEE, TEA);
        assertThat(outcome.findings()).isEmpty();
        assertThat(outcome.result()).isEqualTo(Result.MATCHED);
    }

    @Test
    void tiềnLệchMộtXuĐượcChấpNhậnHaiXuThìKhông() {
        assertThat(invoice("USD", "1500.01", COFFEE, TEA).result()).isEqualTo(Result.MATCHED);
        only(invoice("USD", "1500.02", COFFEE, TEA), Result.MISMATCHED, Severity.MISMATCH, Code.TOTAL, "total");
    }

    @Test
    void sốLượngPhảiBằngĐúng() {
        Outcome outcome = invoice(line("CF-01", null, "100.01", "12.5", "1250"), TEA);
        only(outcome, Result.MISMATCHED, Severity.MISMATCH, Code.QUANTITY, "lines[CF-01].quantity");
        assertThat(outcome.findings().get(0).expected()).isEqualTo("100");
        assertThat(outcome.findings().get(0).actual()).isEqualTo("100.01");
    }

    @Test
    void saiĐơnGiáVàThànhTiền() {
        only(invoice(line("CF-01", null, "100", "12.60", "1250"), TEA), Result.MISMATCHED, Severity.MISMATCH,
                Code.UNIT_PRICE, "lines[CF-01].unitPrice");
        only(invoice(line("CF-01", null, "100", "12.50", "1260"), TEA), Result.MISMATCHED, Severity.MISMATCH,
                Code.LINE_TOTAL, "lines[CF-01].lineTotal");
    }

    @ParameterizedTest
    @CsvSource({"US$,MATCHED", "usd,MATCHED", "EUR,MISMATCHED", "€,MISMATCHED", "$,INCONCLUSIVE", ",INCONCLUSIVE"})
    void đồngTiền(String currency, Result expected) {
        assertThat(invoice(currency, "1500", COFFEE, TEA).result()).isEqualTo(expected);
    }

    @Test
    void mãHàngLạNhưngMôTảKhớpThìVẫnSoNhưngKhôngKếtLuậnKhớp() {
        Outcome outcome = invoice(line("CF-99", "Cà phê hạt", "100", "12.5", "1250"), TEA);
        only(outcome, Result.INCONCLUSIVE, Severity.WARNING, Code.UNREADABLE, "lines[1]");
        assertThat(outcome.findings().get(0).actual()).isEqualTo("CF-99");
        // Vẫn so số liệu: sai số lượng là sai lệch.
        Outcome wrong = invoice(line("CF-99", "Cà phê hạt", "90", "12.5", "1250"), TEA);
        assertThat(wrong.result()).isEqualTo(Result.MISMATCHED);
        assertThat(wrong.findings()).extracting(Finding::code).containsExactly(Code.QUANTITY, Code.UNREADABLE);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {"0.0450|0.0450|MATCHED", "0.0450|0.0451|MISMATCHED",
            "0.0450|0.0520|MISMATCHED", "12.5000|12.51|MISMATCHED", "12.5000|12.50|MATCHED",
            "12.3456|12.35|MATCHED", "12.3456|12.34|MISMATCHED", "12.3456|12.3456|MATCHED",
            "12.3456|12.3457|MISMATCHED", "12.3456|12,3|MATCHED", "12.0000|12|MATCHED", "12.6000|12|MISMATCHED",
            "1.2340|1,234|MATCHED"})
    void đơnGiáSoĐúngTheoSốLẻĐãIn(String expected, String printed, Result result) {
        OrderData one = order("100", item("CF-01", null, "10", expected, "100"));
        assertThat(DocumentComparator.compare(Kind.COMMERCIAL_INVOICE, new Extraction(null, "USD", "100",
                List.of(line("CF-01", null, "10", printed, "100"))), one, null).result()).isEqualTo(result);
    }

    @Test
    void thiếuDòngVàThừaDòng() {
        only(invoice(COFFEE), Result.MISMATCHED, Severity.MISMATCH, Code.LINE_MISSING, "lines[TEA-02]");
        only(invoice(COFFEE, TEA, line("XX-99", null, "1", "1", "1")), Result.MISMATCHED, Severity.MISMATCH,
                Code.LINE_EXTRA, "lines[3]");
    }

    @Test
    void ghépTheoSkuViếtKhácDấu() {
        assertThat(invoice(line("cf 01", null, "100", "12.5", "1250"), TEA).result()).isEqualTo(Result.MATCHED);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CÀ PHÊ HẠT", "ca phe hat", "Mã CF-01, bao 60kg", "Cà phê hạt loại 1"})
    void ghépTheoMôTả(String description) {
        assertThat(invoice(line(null, description, "100", "12.5", "1250"), TEA).result()).isEqualTo(Result.MATCHED);
    }

    @Test
    void môTảKhớpHaiSảnPhẩmThìKhôngĐoán() {
        OrderData twins = order("20", item("A-01", "Cà phê hạt", "1", "10", "10"),
                item("A-02", "Cà phê hạt", "1", "10", "10"));
        Outcome outcome = DocumentComparator.compare(Kind.PACKING_LIST, new Extraction(null, null, null,
                List.of(line(null, "Cà phê hạt", "1", null, null))), twins, null);
        assertThat(outcome.result()).isEqualTo(Result.INCONCLUSIVE);
        assertThat(outcome.findings()).allMatch(f -> f.severity() == Severity.WARNING)
                .extracting(Finding::code).containsExactly(Code.UNREADABLE, Code.LINE_MISSING, Code.LINE_MISSING);
    }

    @Test
    void dòngKhôngGhépĐượcChỉCảnhBáo() {
        Outcome outcome = invoice(COFFEE, line(null, "Hàng lạ", "50", "5", "250"));
        assertThat(outcome.result()).isEqualTo(Result.INCONCLUSIVE);
        assertThat(outcome.findings()).extracting(Finding::code)
                .containsExactly(Code.UNREADABLE, Code.LINE_MISSING);
    }

    @Test
    void cộngDồnDòngCùngSku() {
        assertThat(invoice(line("CF-01", null, "60", "12.5", "750"), line("CF-01", null, "40", "12.5", "500"), TEA)
                .result()).isEqualTo(Result.MATCHED);
    }

    @Test
    void sốMơHồChỉNhậnKhiKhớpGiáTrịMongĐợi() {
        OrderData big = order("12500", item("CF-01", null, "1000", "12.5", "12500"));
        assertThat(DocumentComparator.compare(Kind.COMMERCIAL_INVOICE, new Extraction(null, "USD", "12.500",
                List.of(line("CF-01", null, "1,000", "12,50", "12,500"))), big, null).result())
                .isEqualTo(Result.MATCHED);

        Outcome wrong = DocumentComparator.compare(Kind.PACKING_LIST, new Extraction(null, null, null,
                List.of(line("CF-01", null, "1,001", null, null))), big, null);
        only(wrong, Result.INCONCLUSIVE, Severity.WARNING, Code.UNREADABLE, "lines[CF-01].quantity");
    }

    @Test
    void thiếuGiáTrịLàKhôngĐọcĐược() {
        only(invoice("USD", null, COFFEE, TEA), Result.INCONCLUSIVE, Severity.WARNING, Code.UNREADABLE, "total");
        only(invoice(line("CF-01", null, null, "12.5", "1250"), TEA), Result.INCONCLUSIVE, Severity.WARNING,
                Code.UNREADABLE, "lines[CF-01].quantity");
    }

    @Test
    void saiLệchThắngCảnhBáo() {
        assertThat(invoice("USD", null, line("CF-01", null, "99", "12.5", "1250"), TEA).result())
                .isEqualTo(Result.MISMATCHED);
    }

    @Test
    void khôngCóDòngNàoLàChưaKếtLuận() {
        only(DocumentComparator.compare(Kind.PACKING_LIST, new Extraction(null, null, null, List.of()), ORDER, null),
                Result.INCONCLUSIVE, Severity.WARNING, Code.UNREADABLE, "lines");
    }

    @Test
    void phiếuĐóngGóiChỉSoSốLượng() {
        Outcome outcome = DocumentComparator.compare(Kind.PACKING_LIST, new Extraction("PL", "EUR", "9",
                List.of(line("CF-01", null, "100", "1", "1"), line("TEA-02", null, "50", null, null))), ORDER, null);
        assertThat(outcome.findings()).isEmpty();
        assertThat(outcome.result()).isEqualTo(Result.MATCHED);
    }

    @Test
    void đốiChiếuChéoSốLượngVớiChứngTừKia() {
        Extraction packing = new Extraction(null, null, null, List.of(COFFEE, TEA));
        assertThat(DocumentComparator.compare(Kind.PACKING_LIST, packing, ORDER, List.of(COFFEE, TEA)).findings())
                .isEmpty();
        Outcome outcome = DocumentComparator.compare(Kind.PACKING_LIST, packing, ORDER,
                List.of(line("CF-01", null, "90", null, null), TEA));
        only(outcome, Result.MISMATCHED, Severity.MISMATCH, Code.CROSS_DOCUMENT_QUANTITY, "lines[CF-01].quantity");
        assertThat(outcome.findings().get(0).expected()).isEqualTo("90");
        assertThat(outcome.findings().get(0).message()).contains("hóa đơn thương mại");
        // Bên kia không đọc được thì không kết luận chéo.
        assertThat(DocumentComparator.compare(Kind.PACKING_LIST, packing, ORDER,
                List.of(line("CF-01", null, "??", null, null))).result()).isEqualTo(Result.MATCHED);
    }

    @Test
    void nhiềuGiáTrịMơHồKhôngBùngNổTổHợp() {
        ExtractedLine[] many = new ExtractedLine[200];
        java.util.Arrays.fill(many, line("CF-01", null, "1,234", "12.5", "1,234"));
        assertThat(invoice(many).findings()).extracting(Finding::code).contains(Code.UNREADABLE);
    }

    @Test
    void chỉTraTênChoDòngĐơnChưaGhép() {
        assertThat(DocumentComparator.unmatched(new Extraction(null, null, null,
                List.of(COFFEE, line(null, "Black tea", "1", null, null))), ORDER))
                .extracting(OrderLine::sku).containsExactly("TEA-02");
        assertThat(DocumentComparator.unmatched(new Extraction(null, null, null, List.of(COFFEE)), ORDER)).isEmpty();
    }
}
