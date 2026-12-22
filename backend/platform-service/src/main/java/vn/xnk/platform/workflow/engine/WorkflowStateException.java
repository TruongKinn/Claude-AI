package vn.xnk.platform.workflow.engine;

/** Thao tác không hợp lệ với trạng thái hiện tại của bước. */
public class WorkflowStateException extends RuntimeException {

    public WorkflowStateException(String message) {
        super(message);
    }
}
