package vn.xnk.common.batch;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class BatchSupportTest {

    private final BatchSupport support = new BatchSupport(null);

    @Test
    void recordsErrorPerRecordAndContinues() {
        List<String> rows = List.of("a", "bad", "c");
        List<String> done = new ArrayList<>();

        BatchSupport.BatchReport report = support.process("import", rows, 0, row -> {
            if (row.equals("bad")) {
                throw new IllegalArgumentException("dòng không hợp lệ");
            }
            done.add(row);
        }, next -> { });

        assertThat(done).containsExactly("a", "c");
        assertThat(report.processed()).isEqualTo(2);
        assertThat(report.failed()).isEqualTo(1);
        assertThat(report.errors()).containsExactly(new BatchSupport.RecordError(1, "dòng không hợp lệ"));
        assertThat(report.nextIndex()).isEqualTo(3);
    }

    @Test
    void resumesFromCheckpointAndReportsProgress() {
        List<Integer> items = List.of(10, 20, 30, 40);
        List<Integer> checkpoints = new ArrayList<>();
        List<Integer> seen = new ArrayList<>();

        BatchSupport.BatchReport report = support.process("recalc", items, 2,
                seen::add, checkpoints::add);

        assertThat(seen).containsExactly(30, 40);
        assertThat(checkpoints).containsExactly(3, 4);
        assertThat(report.startIndex()).isEqualTo(2);
        assertThat(report.nextIndex()).isEqualTo(4);
    }
}
