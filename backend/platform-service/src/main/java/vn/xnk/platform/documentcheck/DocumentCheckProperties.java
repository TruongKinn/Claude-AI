package vn.xnk.platform.documentcheck;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Cấu hình AI đối chiếu chứng từ (xnk.document-check.*). Khóa API, model và địa chỉ nhà cung cấp dùng chung với trợ lý
 * ({@code xnk.assistant.*}).
 *
 * @param enabled mặc định tắt: bật lên là gửi nội dung chứng từ ra nhà cung cấp AI bên ngoài
 * @param timeout thời gian chờ một lần trích dữ liệu
 */
@ConfigurationProperties("xnk.document-check")
public record DocumentCheckProperties(@DefaultValue("false") boolean enabled,
        @DefaultValue("120s") Duration timeout) {
}
