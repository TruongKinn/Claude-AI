package vn.xnk.platform.report;

import io.minio.MinioClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Client MinIO (S3 API) lưu tệp báo cáo (xnk.storage.minio.*). Khóa không có giá trị mặc định (fail fast). */
@Configuration(proxyBeanMethods = false)
public class ReportStorageConfig {

    @Bean
    public MinioClient minioClient(@Value("${xnk.storage.minio.endpoint}") String endpoint,
            @Value("${xnk.storage.minio.access-key}") String accessKey,
            @Value("${xnk.storage.minio.secret-key}") String secretKey) {
        return MinioClient.builder().endpoint(endpoint).credentials(accessKey, secretKey).build();
    }
}
