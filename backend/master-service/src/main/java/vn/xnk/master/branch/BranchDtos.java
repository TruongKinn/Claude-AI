package vn.xnk.master.branch;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import vn.xnk.master.common.ActiveStatus;

/** Hình dạng JSON của chi nhánh (master-service.yaml, schema Branch). */
public final class BranchDtos {

    private BranchDtos() {
    }

    /** {@code status} và {@code countryCode} không bắt buộc: mặc định ACTIVE và VN khi tạo; khi sửa, thiếu thì giữ nguyên. */
    public record BranchWrite(
            @NotBlank @Size(max = 20) String code,
            @NotBlank @Size(max = 200) String name,
            @NotBlank @Size(max = 50) String timezone,
            ActiveStatus status,
            @Pattern(regexp = "[A-Z]{2}") String countryCode) {
    }

    public record BranchView(UUID id, String code, String name, String timezone, ActiveStatus status,
            long version, String countryCode) {
    }
}
