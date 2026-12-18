package vn.xnk.logistics.storage;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Cấu hình MinIO (R18). {@code accessKey} và {@code secretKey} không có giá trị mặc định: lấy từ biến môi trường.
 *
 * @param presignedUrlTtl hiệu lực URL ký trước, 60 giây theo R18
 */
@ConfigurationProperties("xnk.storage.minio")
public record MinioProperties(
        String endpoint,
        @DefaultValue("us-east-1") String region,
        String accessKey,
        String secretKey,
        @DefaultValue("xnk-documents") String bucketDocuments,
        @DefaultValue("PT60S") Duration presignedUrlTtl) {
}
