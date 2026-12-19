package vn.xnk.common.jobs;

/** Trạng thái một lần chạy job. RUNNING chỉ tồn tại trong lúc chạy; SKIPPED nghĩa là đang có lần chạy khác giữ khóa. */
public enum JobRunStatus {
    RUNNING, SUCCESS, FAILED, SKIPPED
}
