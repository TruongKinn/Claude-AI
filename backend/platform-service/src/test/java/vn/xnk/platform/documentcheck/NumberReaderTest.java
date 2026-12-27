package vn.xnk.platform.documentcheck;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class NumberReaderTest {

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "100|100", "0|0", "1,234.50|1234.50", "1.234,50|1234.50", "1,234,567|1234567", "1.234.567|1234567",
            "1,234,567.891|1234567.891", "1.234.567,891|1234567.891", "12.5|12.5", "12,5|12.5", "12,50|12.50",
            "0.125|0.125", "0,125|0.125", "1234.567|1234.567", "1.2340|1.2340", "1 234,50|1234.50", "1 234 567|1234567",
            "1'234.50|1234.50", "USD 1,234.50|1234.50", "1.234,50 €|1234.50", "$99.90|99.90", "100 PCS|100",
            "-5|-5", "+7.5|7.5", "1\u00A0234,50|1234.50"})
    void đọcChắcChắn(String raw, String expected) {
        assertThat(NumberReader.read(raw)).containsExactly(new BigDecimal(expected));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {"1,234|1.234|1234", "1.234|1.234|1234", "100,000|100.000|100000",
            "USD 12.500|12.500|12500"})
    void baChữSốSauMộtDấuLàMơHồ(String raw, String asDecimal, String asGrouped) {
        assertThat(NumberReader.read(raw)).containsExactly(new BigDecimal(asDecimal), new BigDecimal(asGrouped));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "abc", "1,23,456", "1.234,56,7", "12 34", "1,234.567.8", "10 x 20", "5-6", "1e5",
            "1,2345,678", "."})
    void khôngPhảiSốHoặcNhómSai(String raw) {
        assertThat(NumberReader.read(raw)).isEmpty();
    }

    @Test
    void rỗngVàQuáDàiKhôngLỗi() {
        assertThat(NumberReader.read(null)).isEmpty();
        char[] digits = new char[10_000];
        Arrays.fill(digits, '9');
        assertThat(NumberReader.read(new String(digits))).isEmpty();
    }
}
