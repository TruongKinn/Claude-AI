package vn.xnk.platform.documentcheck;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URLConnection;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Tải tệp chứng từ từ URL ký trước do logistics-service cấp. Không theo chuyển hướng, giới hạn dung lượng và thời
 * gian. URL chứa chữ ký nên không bao giờ vào log hay thông báo lỗi (kể cả qua thông điệp của IOException).
 */
@Component
class DocumentFileFetcher {

    static final int MAX_BYTES = 20 * 1024 * 1024;

    private static final Logger LOG = LoggerFactory.getLogger(DocumentFileFetcher.class);
    private static final int CONNECT_TIMEOUT_MS = 5_000;
    private static final int READ_TIMEOUT_MS = 15_000;
    private static final Duration TOTAL_TIMEOUT = Duration.ofSeconds(60);

    byte[] fetch(String url) {
        HttpURLConnection http = null;
        try {
            URLConnection connection = URI.create(url).toURL().openConnection();
            if (!(connection instanceof HttpURLConnection opened)) {
                LOG.warn("Tải tệp chứng từ thất bại: giao thức không phải http(s)");
                throw unavailable();
            }
            http = opened;
            http.setInstanceFollowRedirects(false);
            http.setConnectTimeout(CONNECT_TIMEOUT_MS);
            http.setReadTimeout(READ_TIMEOUT_MS);
            int status = http.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) {
                LOG.warn("Tải tệp chứng từ thất bại: HTTP {}", status);
                throw unavailable();
            }
            if (http.getContentLengthLong() > MAX_BYTES) {
                throw tooLarge();
            }
            return readCapped(http.getInputStream());
        } catch (IOException | IllegalArgumentException ex) {
            LOG.warn("Tải tệp chứng từ thất bại: {}", ex.getClass().getSimpleName());
            throw unavailable();
        } finally {
            if (http != null) {
                http.disconnect();
            }
        }
    }

    private static byte[] readCapped(InputStream in) throws IOException {
        long deadline = System.nanoTime() + TOTAL_TIMEOUT.toNanos();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16 * 1024];
        int read;
        while ((read = in.read(buffer)) >= 0) {
            if (out.size() + read > MAX_BYTES) {
                throw tooLarge();
            }
            if (System.nanoTime() > deadline) {
                throw new IOException("quá thời gian");
            }
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }

    static ApiException tooLarge() {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Tệp chứng từ vượt quá 20 MB");
    }

    private static ApiException unavailable() {
        return new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Không tải được tệp chứng từ");
    }
}
