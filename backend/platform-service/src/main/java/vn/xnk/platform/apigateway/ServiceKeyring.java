package vn.xnk.platform.apigateway;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.xnk.common.crypto.CryptoProperties;
import vn.xnk.common.crypto.FieldCipher;

/**
 * Giải mã dữ liệu do các service nghiệp vụ mã hóa. Mỗi service (trade, finance, master...) giữ bộ khóa riêng trong
 * bảng {@code crypto_key} của schema mình, nên khóa của platform không giải được cột của service khác. Lớp này đọc
 * khóa từ các schema đó (cùng KEK XNK_CRYPTO_KEK) và thử từng khóa đúng phiên bản; GCM xác thực nên chỉ khóa đúng
 * mới mở được. Chỉ đọc, không tạo hay xoay khóa.
 */
@Component
public class ServiceKeyring {

    private record Entry(String schema, int version, SecretKey key) {
    }

    private final JdbcTemplate jdbc;
    private final SecretKey kek;
    private final List<Entry> entries = new CopyOnWriteArrayList<>();
    private volatile boolean loaded;

    public ServiceKeyring(JdbcTemplate jdbc, CryptoProperties properties) {
        this.jdbc = jdbc;
        this.kek = properties.kek().isBlank() ? null
                : new SecretKeySpec(Base64.getDecoder().decode(properties.kek().trim()), "AES");
    }

    /** Giải mã một giá trị {@code enc:v1:<phiên bản>:<base64>}; ném IllegalStateException nếu không khóa nào khớp. */
    public String decrypt(String stored) {
        String rest = stored.substring(FieldCipher.PREFIX.length());
        int sep = rest.indexOf(':');
        if (sep <= 0) {
            throw new IllegalStateException("Định dạng dữ liệu mã hóa không hợp lệ");
        }
        int version = Integer.parseInt(rest.substring(0, sep));
        byte[] sealed = Base64.getDecoder().decode(rest.substring(sep + 1));
        for (int attempt = 0; attempt < 2; attempt++) {
            for (Entry e : candidates(version)) {
                byte[] plain = tryOpen(e.key(), sealed);
                if (plain != null) {
                    return new String(plain, StandardCharsets.UTF_8);
                }
            }
            reload(); // khóa có thể vừa được xoay vòng: nạp lại một lần
        }
        throw new IllegalStateException("Không khóa nào của các service giải mã được giá trị này");
    }

    private List<Entry> candidates(int version) {
        if (!loaded) {
            reload();
        }
        return entries.stream().filter(e -> e.version() == version).toList();
    }

    private synchronized void reload() {
        List<Entry> fresh = new ArrayList<>();
        List<String> schemas = jdbc.queryForList("SELECT table_schema FROM information_schema.tables"
                + " WHERE table_name = 'crypto_key'", String.class);
        for (String schema : schemas) {
            String quoted = "\"" + schema.replace("\"", "\"\"") + "\"";
            jdbc.query("SELECT key_version, key_material FROM " + quoted + ".crypto_key", rs -> {
                try {
                    fresh.add(new Entry(schema, rs.getInt(1), unwrap(rs.getString(2))));
                } catch (RuntimeException ex) {
                    // Khóa không đọc được (thiếu KEK...): bỏ qua, các khóa khác vẫn dùng được.
                }
            });
        }
        entries.clear();
        entries.addAll(fresh);
        loaded = true;
    }

    private SecretKey unwrap(String material) {
        if (material.startsWith("raw:")) {
            return new SecretKeySpec(Base64.getDecoder().decode(material.substring(4)), "AES");
        }
        if (material.startsWith("kek:") && kek != null) {
            byte[] sealed = Base64.getDecoder().decode(material.substring(4));
            byte[] raw = tryOpen(kek, sealed);
            if (raw != null) {
                return new SecretKeySpec(raw, "AES");
            }
        }
        throw new IllegalStateException("Không đọc được vật liệu khóa");
    }

    private static byte[] tryOpen(SecretKey key, byte[] sealed) {
        if (sealed.length < 28) {
            return null;
        }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, sealed, 0, 12));
            return cipher.doFinal(sealed, 12, sealed.length - 12);
        } catch (java.security.GeneralSecurityException ex) {
            return null;
        }
    }
}
