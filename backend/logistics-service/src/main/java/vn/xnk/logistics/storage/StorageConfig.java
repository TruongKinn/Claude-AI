package vn.xnk.logistics.storage;

import io.minio.MinioClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Khởi tạo client MinIO. Vùng (region) được đặt tường minh để ký URL không gọi GetBucketLocation. */
@Configuration(proxyBeanMethods = false)
public class StorageConfig {

    @Bean
    public MinioClient minioClient(MinioProperties props) {
        return MinioClient.builder()
                .endpoint(props.endpoint())
                .region(props.region())
                .credentials(props.accessKey(), props.secretKey())
                .build();
    }
}
