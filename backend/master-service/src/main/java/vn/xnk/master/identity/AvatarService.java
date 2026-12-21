package vn.xnk.master.identity;

import java.io.IOException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Ảnh đại diện của người đăng nhập. Chỉ thao tác trên tài khoản của chính người gọi (khóa lấy từ JWT).
 * Kiểu ảnh được xác định theo nội dung tệp (chữ ký đầu tệp), không theo tên hay Content-Type do client gửi.
 */
@Service
public class AvatarService {

    static final long MAX_BYTES = 20L * 1024 * 1024;

    private final UserAvatarRepository avatars;
    private final AccessContextService access;

    public AvatarService(UserAvatarRepository avatars, AccessContextService access) {
        this.avatars = avatars;
        this.access = access;
    }

    /** Thay ảnh hiện tại (hoặc thêm mới). */
    @Transactional
    public void replace(String keycloakSub, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Chưa chọn ảnh");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE, "Ảnh tối đa 20 MB");
        }
        byte[] data = readBytes(file);
        String contentType = detectContentType(data).orElseThrow(
                () -> new ApiException(ErrorCode.UNSUPPORTED_MEDIA_TYPE, "Chỉ nhận ảnh JPEG, PNG hoặc WebP"));
        UUID userId = userId(keycloakSub);
        UserAvatar avatar = avatars.findByUserId(userId)
                .orElseGet(() -> new UserAvatar(Ids.newUuidV7(), userId));
        avatar.setImage(contentType, data);
        avatars.saveAndFlush(avatar);
    }

    /** Xóa ảnh. Không có ảnh thì không làm gì. */
    @Transactional
    public void remove(String keycloakSub) {
        UUID userId = userId(keycloakSub);
        avatars.findByUserId(userId).ifPresent(avatars::delete);
    }

    @Transactional(readOnly = true)
    public UserAvatar get(String keycloakSub) {
        return avatars.findByUserId(userId(keycloakSub))
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Chưa có ảnh đại diện"));
    }

    /** Thời điểm cập nhật ảnh, null khi chưa có ảnh. Dùng làm khóa làm mới phía giao diện. */
    @Transactional(readOnly = true)
    public Instant updatedAt(UUID userId) {
        return avatars.findUpdatedAt(userId).orElse(null);
    }

    /** Nhận diện JPEG, PNG, WebP theo chữ ký tệp. Trả rỗng nếu không thuộc ba loại này. */
    static Optional<String> detectContentType(byte[] d) {
        if (d == null) {
            return Optional.empty();
        }
        if (d.length >= 3 && (d[0] & 0xFF) == 0xFF && (d[1] & 0xFF) == 0xD8 && (d[2] & 0xFF) == 0xFF) {
            return Optional.of("image/jpeg");
        }
        if (d.length >= 8 && (d[0] & 0xFF) == 0x89 && d[1] == 'P' && d[2] == 'N' && d[3] == 'G'
                && d[4] == 0x0D && d[5] == 0x0A && d[6] == 0x1A && d[7] == 0x0A) {
            return Optional.of("image/png");
        }
        if (d.length >= 12 && d[0] == 'R' && d[1] == 'I' && d[2] == 'F' && d[3] == 'F'
                && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P') {
            return Optional.of("image/webp");
        }
        return Optional.empty();
    }

    private UUID userId(String keycloakSub) {
        return access.findActiveBySub(keycloakSub)
                .map(u -> u.getId())
                .orElseThrow(() -> new ApiException(ErrorCode.ACCESS_DENIED,
                        "Tài khoản không tồn tại hoặc đã bị vô hiệu"));
    }

    private static byte[] readBytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Không đọc được tệp ảnh");
        }
    }
}
