package vn.xnk.common.batch;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import java.util.function.IntConsumer;
import net.javacrumbs.shedlock.core.DefaultLockingTaskExecutor;
import net.javacrumbs.shedlock.core.LockConfiguration;
import net.javacrumbs.shedlock.core.LockProvider;
import org.springframework.stereotype.Component;

/**
 * Hỗ trợ job chạy lại từ điểm dừng, ghi lỗi theo bản ghi và không chạy trùng đồng thời (R21, FR-037).
 */
@Component
public class BatchSupport {

    private final LockProvider lockProvider;

    public BatchSupport(LockProvider lockProvider) {
        this.lockProvider = lockProvider;
    }

    public record RecordError(int index, String message) {
    }

    /**
     * @param startIndex  vị trí bắt đầu (lấy từ checkpoint của lần chạy trước)
     * @param nextIndex   vị trí tiếp theo cần chạy nếu job dừng giữa chừng
     */
    public record BatchReport(String job, int startIndex, int nextIndex, int processed, int failed,
            List<RecordError> errors) {
    }

    /**
     * Xử lý từng bản ghi từ {@code startIndex}. Lỗi của một bản ghi được ghi lại và job tiếp tục.
     * {@code checkpoint} nhận vị trí kế tiếp sau mỗi bản ghi để lưu tiến độ.
     */
    public <T> BatchReport process(String job, List<T> items, int startIndex, Consumer<T> action,
            IntConsumer checkpoint) {
        List<RecordError> errors = new ArrayList<>();
        int processed = 0;
        int next = startIndex;
        for (int i = startIndex; i < items.size(); i++) {
            try {
                action.accept(items.get(i));
                processed++;
            } catch (RuntimeException ex) {
                errors.add(new RecordError(i, ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage()));
            }
            next = i + 1;
            checkpoint.accept(next);
        }
        return new BatchReport(job, startIndex, next, processed, errors.size(), List.copyOf(errors));
    }

    /** Chạy {@code task} nếu giành được khóa; trả {@code false} nếu instance khác đang giữ khóa. */
    public boolean runExclusively(String lockName, Duration lockAtMost, Runnable task) {
        AtomicBoolean ran = new AtomicBoolean();
        Runnable guarded = () -> {
            ran.set(true);
            task.run();
        };
        LockConfiguration configuration = new LockConfiguration(Instant.now(), lockName, lockAtMost, Duration.ZERO);
        new DefaultLockingTaskExecutor(lockProvider).executeWithLock(guarded, configuration);
        return ran.get();
    }
}
