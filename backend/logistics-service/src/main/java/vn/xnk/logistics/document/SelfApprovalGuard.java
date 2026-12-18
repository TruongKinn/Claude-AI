package vn.xnk.logistics.document;

import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** FR-012: người duyệt (hoặc từ chối) phải khác người lập và người nộp chứng từ. Được gọi trong cùng transaction. */
@Component
public class SelfApprovalGuard {

    public void check(UUID actorId, UUID createdBy, UUID submittedBy) {
        if (actorId.equals(createdBy) || actorId.equals(submittedBy)) {
            throw new ApiException(ErrorCode.SELF_APPROVAL_FORBIDDEN,
                    "Người lập hoặc người nộp không được duyệt chứng từ này");
        }
    }
}
