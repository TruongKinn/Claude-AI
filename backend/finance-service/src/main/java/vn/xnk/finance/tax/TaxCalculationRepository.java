package vn.xnk.finance.tax;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

public interface TaxCalculationRepository extends JpaRepository<TaxCalculation, UUID>,
        ScopedRepository<TaxCalculation, UUID> {

    List<TaxCalculation> findAllByOrderIdOrderByStageAscTaxTypeAsc(UUID orderId);

    List<TaxCalculation> findAllByOrderIdAndStageAndTaxType(UUID orderId, String stage, String taxType);

    boolean existsByOrderIdAndStage(UUID orderId, String stage);
}
