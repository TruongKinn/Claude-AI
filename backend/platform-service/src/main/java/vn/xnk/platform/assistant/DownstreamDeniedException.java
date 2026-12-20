package vn.xnk.platform.assistant;

/** Service đích từ chối (401/403) hoặc không thấy (404): ngoài quyền hoặc phạm vi chi nhánh của người dùng. */
public class DownstreamDeniedException extends RuntimeException {

    private final int status;

    public DownstreamDeniedException(int status) {
        super("Service đích trả mã " + status);
        this.status = status;
    }

    public int status() {
        return status;
    }
}
