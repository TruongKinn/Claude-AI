package vn.xnk.common.crypto;

import jakarta.persistence.EntityManagerFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Đăng ký lõi mã hóa. Khi khởi động, mọi giá trị tiền còn ở dạng bản rõ được mã hóa lại (backfill, idempotent).
 */
@Configuration(proxyBeanMethods = false)
public class CryptoConfig {

    private static final Logger log = LoggerFactory.getLogger(CryptoConfig.class);

    @Bean
    public CryptoKeyStore cryptoKeyStore(JdbcTemplate jdbc, PlatformTransactionManager transactions,
            CryptoProperties properties) {
        return new CryptoKeyStore(jdbc, new TransactionTemplate(transactions), properties);
    }

    @Bean
    public FieldCipher fieldCipher(CryptoKeyStore keys) {
        FieldCipher cipher = new FieldCipher(keys);
        CryptoRuntime.install(cipher);
        return cipher;
    }

    @Bean
    public ColumnEncryptionService columnEncryptionService(EntityManagerFactory emf, JdbcTemplate jdbc,
            FieldCipher cipher, CryptoKeyStore keys) {
        return new ColumnEncryptionService(emf, jdbc, cipher, keys);
    }

    @Bean
    public ApplicationRunner columnEncryptionBackfill(ColumnEncryptionService columns, CryptoKeyStore keys) {
        return (ApplicationArguments args) -> {
            if (columns.targets().isEmpty()) {
                return; // service không có cột tiền nào: không tạo khóa thừa
            }
            keys.ensureLoaded();
            long converted = columns.reencryptAll().stream().mapToLong(ColumnEncryptionService.ReencryptResult::converted).sum();
            if (converted > 0) {
                log.info("Backfill mã hóa khi khởi động: {} giá trị", converted);
            }
        };
    }
}
