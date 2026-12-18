package vn.xnk.common.ratelimit;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Cấu hình giới hạn tần suất theo nhóm endpoint (R23, rate-limits.yml). */
@ConfigurationProperties("xnk.rate-limit")
public record RateLimitProperties(@DefaultValue("true") boolean enabled, List<Rule> rules) {

    public RateLimitProperties {
        rules = rules == null ? List.of() : List.copyOf(rules);
    }

    /**
     * @param pathPattern mẫu đường dẫn kiểu Ant, ví dụ {@code /api/**}
     * @param capacity    số yêu cầu tối đa trong một cửa sổ
     * @param window      độ dài cửa sổ, làm đầy lại liên tục theo tỷ lệ
     * @param key         định danh đếm: theo người dùng (USER), theo IP, hoặc theo đối tác (PARTNER, chỉ áp cho tài
     *                    khoản cổng và chạy thêm bên cạnh nhóm thường)
     */
    public record Rule(String name, String pathPattern, int capacity, Duration window, KeyType key) {

        public Rule {
            key = key == null ? KeyType.USER : key;
        }
    }

    public enum KeyType {
        USER,
        IP,
        PARTNER
    }
}
