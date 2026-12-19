package vn.xnk.common.jobs;

/**
 * Kết quả một lần chạy. {@code processed} và {@code failed} là null khi job không báo số liệu.
 * Thông báo lỗi được cắt còn tối đa {@value #MAX_ERROR} ký tự để khớp cột error_message.
 */
public record JobOutcome(JobRunStatus status, Integer processed, Integer failed, String errorMessage) {

    static final int MAX_ERROR = 500;

    /** Job chạy xong. Có ít nhất một bản ghi lỗi thì trạng thái là FAILED (lỗi từng bản ghi, job vẫn đi tiếp). */
    public static JobOutcome completed(Integer processed, Integer failed, String errorMessage) {
        boolean anyFailed = failed != null && failed > 0;
        return new JobOutcome(anyFailed ? JobRunStatus.FAILED : JobRunStatus.SUCCESS, processed, failed,
                truncate(errorMessage));
    }

    public static JobOutcome skipped(String reason) {
        return new JobOutcome(JobRunStatus.SKIPPED, null, null, truncate(reason));
    }

    public static JobOutcome failed(RuntimeException ex) {
        String message = ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage();
        return new JobOutcome(JobRunStatus.FAILED, null, null, truncate(message));
    }

    /** Có việc để ghi lại không: có bản ghi được xử lý hoặc có lỗi. Dùng cho job chạy dày (poll). */
    public boolean hasWork() {
        return (processed != null && processed > 0) || (failed != null && failed > 0) || status == JobRunStatus.FAILED;
    }

    static String truncate(String text) {
        if (text == null || text.length() <= MAX_ERROR) {
            return text;
        }
        return text.substring(0, MAX_ERROR);
    }
}
