package vn.xnk.common.jobs;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Nội dung PUT .../jobs/{name}/schedule. {@code reason} không bắt buộc nhưng nên ghi để lịch sử có ý nghĩa. */
public record JobScheduleUpdate(
        @NotBlank @Size(max = 100) String cron,
        @NotBlank @Size(max = 64) String timeZone,
        @NotNull Boolean enabled,
        @Size(max = 300) String reason) {
}
