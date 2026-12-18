package vn.xnk.logistics.storage;

import io.minio.BucketExistsArgs;
import io.minio.CopyObjectArgs;
import io.minio.CopySource;
import io.minio.GetObjectArgs;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MakeBucketArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import io.minio.http.Method;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.URI;
import java.time.Instant;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Lưu tệp ở MinIO (R18): ghi, đọc, sao chép, xóa và cấp URL ký trước có hiệu lực 60 giây. Cơ sở dữ liệu chỉ giữ
 * khóa đối tượng. Lỗi từ MinIO trở thành {@link ErrorCode#DEPENDENCY_UNAVAILABLE}.
 */
@Component
public class ObjectStorageClient {

    private final MinioClient client;
    private final MinioProperties props;
    private volatile boolean bucketReady;

    public ObjectStorageClient(MinioClient client, MinioProperties props) {
        this.client = client;
        this.props = props;
    }

    public void put(String key, byte[] content, String contentType) {
        call(() -> {
            ensureBucket();
            client.putObject(PutObjectArgs.builder()
                    .bucket(props.bucketDocuments())
                    .object(key)
                    .stream(new ByteArrayInputStream(content), content.length, -1)
                    .contentType(contentType)
                    .build());
            return null;
        });
    }

    public byte[] get(String key) {
        return call(() -> {
            try (InputStream in = client.getObject(GetObjectArgs.builder()
                    .bucket(props.bucketDocuments())
                    .object(key)
                    .build())) {
                return in.readAllBytes();
            }
        });
    }

    public void copy(String sourceKey, String targetKey) {
        call(() -> {
            client.copyObject(CopyObjectArgs.builder()
                    .bucket(props.bucketDocuments())
                    .object(targetKey)
                    .source(CopySource.builder().bucket(props.bucketDocuments()).object(sourceKey).build())
                    .build());
            return null;
        });
    }

    public void remove(String key) {
        call(() -> {
            client.removeObject(RemoveObjectArgs.builder().bucket(props.bucketDocuments()).object(key).build());
            return null;
        });
    }

    /** URL GET ký trước. Ký cục bộ bằng khóa, không gọi máy chủ MinIO. */
    public URI presignedGetUrl(String key) {
        return URI.create(call(() -> client.getPresignedObjectUrl(GetPresignedObjectUrlArgs.builder()
                .method(Method.GET)
                .bucket(props.bucketDocuments())
                .object(key)
                .expiry((int) props.presignedUrlTtl().toSeconds(), TimeUnit.SECONDS)
                .build())));
    }

    public Instant presignedUrlExpiresAt() {
        return Instant.now().plus(props.presignedUrlTtl());
    }

    private void ensureBucket() throws Exception {
        if (bucketReady) {
            return;
        }
        if (!client.bucketExists(BucketExistsArgs.builder().bucket(props.bucketDocuments()).build())) {
            client.makeBucket(MakeBucketArgs.builder().bucket(props.bucketDocuments()).build());
        }
        bucketReady = true;
    }

    private <T> T call(Action<T> action) {
        try {
            return action.run();
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Kho tệp tạm thời không khả dụng");
        }
    }

    @FunctionalInterface
    private interface Action<T> {
        T run() throws Exception;
    }
}
