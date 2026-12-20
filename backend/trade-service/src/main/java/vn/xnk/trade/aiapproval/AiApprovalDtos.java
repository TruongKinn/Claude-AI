package vn.xnk.trade.aiapproval;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** DTO của API quản lý AI tự duyệt. Số tiền là chuỗi để không mất độ chính xác. */
public final class AiApprovalDtos {

    private AiApprovalDtos() {
    }

    public record BranchConfigView(UUID branchId, boolean enabled, String maxOrderAmount, int dailyCap,
            int approvedToday, Instant updatedAt, String updatedBy) {
    }

    /** {@code globalEnabled} là công tắc tổng của ứng dụng (biến môi trường); tắt thì mọi chi nhánh đều không chạy. */
    public record Overview(boolean globalEnabled, List<BranchConfigView> branches) {
    }

    public record ConfigWrite(
            @NotNull Boolean enabled,
            @Pattern(regexp = "^\\d{1,15}(\\.\\d{1,4})?$") String maxOrderAmount,
            @NotNull @Min(0) @Max(1000) Integer dailyCap) {
    }

    public record DecisionView(UUID id, UUID orderId, String orderNo, UUID branchId, String outcome, String summary,
            JsonNode checks, String decidedBy, Instant decidedAt) {
    }

    public record BandView(UUID productId, String currency, String minPrice, String maxPrice, Instant updatedAt,
            String updatedBy) {
    }

    public record BandWrite(
            @NotNull UUID productId,
            @NotNull @Pattern(regexp = "^[A-Z]{3}$") String currency,
            @NotNull @Pattern(regexp = "^\\d{1,15}(\\.\\d{1,4})?$") String minPrice,
            @NotNull @Pattern(regexp = "^\\d{1,15}(\\.\\d{1,4})?$") String maxPrice) {
    }

    public record RevokeRequest(@NotBlank @Size(max = 500) String reason) {
    }
}
