package vn.xnk.common.security;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Quyền và phạm vi của người dùng do master-service cấp (R7). JWT chỉ mang {@code sub};
 * mọi quyết định nghiệp vụ dựa trên đối tượng này.
 *
 * @param branchIds   chi nhánh được truy cập (nội bộ phải có ít nhất một)
 * @param partnerIds  đối tác được truy cập; rỗng với nội bộ nghĩa là không giới hạn đối tác
 * @param currencies  đồng tiền được truy cập; rỗng nghĩa là không lọc theo đồng tiền
 * @param valueLimits ngưỡng giá trị hợp đồng theo đồng tiền (FR-003)
 */
public record AccessContext(
        UUID userId,
        String keycloakSub,
        Realm realm,
        Set<String> permissions,
        Set<UUID> branchIds,
        Set<UUID> partnerIds,
        Set<String> currencies,
        Map<String, BigDecimal> valueLimits) {

    public AccessContext {
        permissions = permissions == null ? Set.of() : Set.copyOf(permissions);
        branchIds = branchIds == null ? Set.of() : Set.copyOf(branchIds);
        partnerIds = partnerIds == null ? Set.of() : Set.copyOf(partnerIds);
        currencies = currencies == null ? Set.of() : Set.copyOf(currencies);
        valueLimits = valueLimits == null ? Map.of() : Map.copyOf(valueLimits);
    }

    public boolean hasPermission(String permission) {
        return permissions.contains(permission);
    }
}
