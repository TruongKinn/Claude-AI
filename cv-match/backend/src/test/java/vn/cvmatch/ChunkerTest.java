package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ChunkerTest {
    private static final String LONG = "Tuyển Java.\n\n- " + "kinh nghiệm ".repeat(200) + "\n- " + "x".repeat(2000);

    @Test void chunksNeverExceed800() {
        assertThat(Chunker.split(LONG)).isNotEmpty().allSatisfy(c -> assertThat(c.length()).isBetween(1, 800));
    }

    @Test void chunksLoseNoText() {
        assertThat(String.join("", Chunker.split(LONG)).replaceAll("\\s", ""))
                .isEqualTo(LONG.replaceAll("\\s", ""));
    }
}
