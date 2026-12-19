package vn.xnk.common.crypto;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.crypto.ColumnEncryptionService.FieldStatus;
import vn.xnk.common.crypto.ColumnEncryptionService.ReencryptResult;
import vn.xnk.common.crypto.CryptoKeyStore.KeyMeta;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * API quản trị mã hóa dữ liệu của một service: xem khóa, xem tiến độ mã hóa từng cột, xoay khóa, và thử mã hóa/giải mã.
 * Gốc đường dẫn lấy từ {@code xnk.crypto.admin-path}. Mọi endpoint yêu cầu {@code user:manage}; không endpoint nào
 * trả vật liệu khóa.
 */
@RestController
@RequestMapping("${xnk.crypto.admin-path:/api/v1/admin/crypto}")
public class CryptoAdminController {

    static final int MAX_TEST_LENGTH = 4000;

    public record RotateResponse(int activeVersion, List<ReencryptResult> reencrypted) {
    }

    public record EncryptRequest(String plain) {
    }

    public record EncryptResponse(int keyVersion, String cipher) {
    }

    public record DecryptRequest(String cipher) {
    }

    public record DecryptResponse(String plain) {
    }

    private final CryptoKeyStore keys;
    private final ColumnEncryptionService columns;
    private final FieldCipher cipher;

    public CryptoAdminController(CryptoKeyStore keys, ColumnEncryptionService columns, FieldCipher cipher) {
        this.keys = keys;
        this.columns = columns;
        this.cipher = cipher;
    }

    @GetMapping("/keys")
    @RequiresPermission("user:manage")
    public List<KeyMeta> keys() {
        return keys.list();
    }

    @GetMapping("/fields")
    @RequiresPermission("user:manage")
    public List<FieldStatus> fields() {
        return columns.statuses();
    }

    /** Tạo khóa ACTIVE mới rồi mã hóa lại mọi giá trị còn dùng khóa cũ. */
    @PostMapping("/keys/rotate")
    @RequiresPermission("user:manage")
    public RotateResponse rotate() {
        keys.rotate();
        return new RotateResponse(keys.activeVersion(), columns.reencryptAll());
    }

    @PostMapping("/test/encrypt")
    @RequiresPermission("user:manage")
    public EncryptResponse encrypt(@RequestBody EncryptRequest request) {
        String plain = request == null ? null : request.plain();
        if (plain == null || plain.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Thiếu nội dung cần mã hóa");
        }
        if (plain.length() > MAX_TEST_LENGTH) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Nội dung vượt quá " + MAX_TEST_LENGTH + " ký tự");
        }
        String sealed = cipher.encryptText(plain);
        return new EncryptResponse(FieldCipher.keyVersionOf(sealed), sealed);
    }

    @PostMapping("/test/decrypt")
    @RequiresPermission("user:manage")
    public DecryptResponse decrypt(@RequestBody DecryptRequest request) {
        String sealed = request == null ? null : request.cipher();
        if (!FieldCipher.isEncrypted(sealed)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Chuỗi không đúng định dạng " + FieldCipher.PREFIX + "...");
        }
        try {
            return new DecryptResponse(cipher.decryptText(sealed));
        } catch (IllegalArgumentException | IllegalStateException ex) {
            // Sai phiên bản khóa hoặc bị sửa: báo 422, không lộ chi tiết mật mã.
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Không giải mã được: sai khóa hoặc chuỗi đã bị thay đổi");
        }
    }
}
