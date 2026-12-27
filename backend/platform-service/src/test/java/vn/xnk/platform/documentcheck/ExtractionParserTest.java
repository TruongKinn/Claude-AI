package vn.xnk.platform.documentcheck;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Collections;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.ObjectMapper;

class ExtractionParserTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String LINE =
            "{\"description\":\" Cà phê\\n hạt \",\"sku\":\"\",\"quantity\":\"1\",\"unitPrice\":null,\"lineTotal\":\"2\"}";

    private static String document(String lines) {
        return "{\"number\":\"INV-1\",\"currency\":\"USD\",\"total\":\"2\",\"lines\":[" + lines + "]}";
    }

    @Test
    void đọcĐúngVàLàmSạchChuỗi() {
        var extraction = ExtractionParser.parse(JSON, document(LINE)).orElseThrow();
        assertThat(extraction.number()).isEqualTo("INV-1");
        assertThat(extraction.lines()).singleElement().satisfies(l -> {
            assertThat(l.description()).isEqualTo("Cà phê  hạt");
            assertThat(l.sku()).isNull();
            assertThat(l.unitPrice()).isNull();
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "không phải json", "[]", "null", "{}", "{\"lines\":{}}", "{\"lines\":[1]}",
            "{\"lines\":[],\"approve\":true}", "{\"lines\":[{\"quantity\":5}]}", "{\"lines\":[{\"x\":\"1\"}]}",
            "{\"total\":12,\"lines\":[]}", "{\"lines\":[", "{\"currency\":\"đồng tiền rất dài\",\"lines\":[]}"})
    void saiKhuônThìBỏCả(String json) {
        assertThat(ExtractionParser.parse(JSON, json)).isEmpty();
    }

    @Test
    void giớiHạnSốDòngVàĐộDài() {
        assertThat(ExtractionParser.parse(JSON, document(String.join(",", Collections.nCopies(200, LINE)))))
                .isPresent();
        assertThat(ExtractionParser.parse(JSON, document(String.join(",", Collections.nCopies(201, LINE)))))
                .isEmpty();
        assertThat(ExtractionParser.parse(JSON, document("{\"description\":\"" + "a".repeat(501) + "\"}")))
                .isEmpty();
        assertThat(ExtractionParser.parse(JSON, " ".repeat(200_000) + document(LINE))).isEmpty();
        assertThat(ExtractionParser.parse(JSON, null)).isEmpty();
    }
}
