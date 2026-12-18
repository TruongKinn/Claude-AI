package vn.xnk.platform.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import vn.xnk.platform.notification.Notification.EmailStatus;

/**
 * Gửi email thông báo qua SMTP (FR-027). Khung thư (lời chào, chân thư) theo ngôn ngữ của người nhận;
 * nội dung nghiệp vụ lấy từ {@link NotificationTemplates}. Lỗi SMTP không làm hỏng luồng: trả {@code FAILED}.
 */
@Component
public class EmailSender {

    private static final Logger log = LoggerFactory.getLogger(EmailSender.class);

    private final JavaMailSender mailSender;
    private final String from;

    public EmailSender(JavaMailSender mailSender, @Value("${xnk.notification.mail-from}") String from) {
        this.mailSender = mailSender;
        this.from = from;
    }

    public EmailStatus send(String to, String locale, NotificationTemplates.Message message, String link) {
        boolean english = "en".equalsIgnoreCase(locale);
        SimpleMailMessage mail = new SimpleMailMessage();
        mail.setFrom(from);
        mail.setTo(to);
        mail.setSubject(message.title());
        mail.setText((english ? "Hello,\n\n" : "Xin chào,\n\n")
                + message.body() + "\n\n"
                + (link == null ? "" : (english ? "Details: " : "Chi tiết: ") + link + "\n\n")
                + (english ? "XNK system" : "Hệ thống XNK"));
        try {
            mailSender.send(mail);
            return EmailStatus.SENT;
        } catch (MailException ex) {
            log.warn("Gửi email thông báo thất bại: {}", ex.getMessage());
            return EmailStatus.FAILED;
        }
    }
}
