package vn.xnk.master.threshold;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApprovalThresholdRepository extends JpaRepository<ApprovalThreshold, UUID> {

    Optional<ApprovalThreshold> findByCurrencyAndEffectiveFrom(String currency, LocalDate effectiveFrom);

    /** Ngưỡng đang hiệu lực vào một ngày: dòng có ngày hiệu lực muộn nhất không vượt ngày đó. */
    Optional<ApprovalThreshold> findFirstByCurrencyAndEffectiveFromLessThanEqualOrderByEffectiveFromDesc(
            String currency, LocalDate date);

    List<ApprovalThreshold> findAllByOrderByCurrencyAscEffectiveFromDesc();
}
