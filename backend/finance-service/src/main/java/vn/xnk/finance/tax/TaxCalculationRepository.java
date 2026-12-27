package vn.xnk.finance.tax;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.xnk.common.security.ScopedRepository;

public interface TaxCalculationRepository extends JpaRepository<TaxCalculation, UUID>,
        ScopedRepository<TaxCalculation, UUID> {

    List<TaxCalculation> findAllByOrderIdOrderByStageAscTaxTypeAsc(UUID orderId);

    List<TaxCalculation> findAllByOrderIdAndStageAndTaxType(UUID orderId, String stage, String taxType);

    /** Thuế nhập khẩu VND của một dòng ở một bước; chỉ các cột cần cho giá vốn, tránh giải mã cột tiền khác. */
    record DutyRow(UUID orderId, UUID orderLineId, String stage, BigDecimal baseTaxAmount) {
    }

    @Query("select t.orderId, t.orderLineId, t.stage, t.baseTaxAmount from TaxCalculation t "
            + "where t.orderId in :orderIds and t.taxType = 'IMPORT_DUTY'")
    List<DutyRow> findImportDuties(@Param("orderIds") Collection<UUID> orderIds);

    boolean existsByOrderIdAndStage(UUID orderId, String stage);
}
