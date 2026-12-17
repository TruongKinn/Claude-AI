package vn.xnk.common.web;

import java.util.List;
import java.util.Locale;
import org.springframework.context.MessageSource;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.web.servlet.LocaleResolver;
import org.springframework.web.servlet.i18n.AcceptHeaderLocaleResolver;

/**
 * Thông báo theo Accept-Language (R25). Không khai báo bean trùng tên với Spring Boot: Boot đọc các
 * giá trị mặc định từ {@code XnkDefaultsEnvironmentPostProcessor} (basename, locale mặc định vi).
 * Hai hàm này dùng khi cần cấu hình tường minh, ví dụ trong test.
 */
public final class MessageConfig {

    public static final Locale VIETNAMESE = Locale.forLanguageTag("vi");
    public static final Locale ENGLISH = Locale.forLanguageTag("en");

    private MessageConfig() {
    }

    public static MessageSource messageSource() {
        ResourceBundleMessageSource source = new ResourceBundleMessageSource();
        source.setBasename("messages");
        source.setDefaultEncoding("UTF-8");
        source.setFallbackToSystemLocale(false);
        return source;
    }

    public static LocaleResolver localeResolver() {
        AcceptHeaderLocaleResolver resolver = new AcceptHeaderLocaleResolver();
        resolver.setDefaultLocale(VIETNAMESE);
        resolver.setSupportedLocales(List.of(VIETNAMESE, ENGLISH));
        return resolver;
    }
}
