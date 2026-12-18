package vn.xnk.master.support;

import java.util.Set;

/**
 * Thao tác đã khai báo trong master-service.yaml nhưng chưa được cài đặt, vì thuộc task sau. Test phân quyền và
 * test khớp hợp đồng loại trừ đúng các thao tác này. Khi cài xong một thao tác, xóa nó khỏi danh sách; nếu quên,
 * test khớp hợp đồng sẽ báo thao tác thừa.
 */
public final class DeferredContractOperations {

    /** Hiện không còn thao tác hoãn: anonymizePartnerPersonalData đã cài đặt (T213). */
    public static final Set<String> OPERATION_IDS = Set.of();

    private DeferredContractOperations() {
    }
}
