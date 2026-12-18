package vn.xnk.finance.ref;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefTaxRateRepository extends JpaRepository<RefTaxRate, UUID> {

    /** Biểu thuế đang hiệu lực của (mã HS, loại thuế) vào một ngày. Master đảm bảo không chồng khoảng. */
    @Query("select r from RefTaxRate r where r.hsCode = :hsCode and r.taxType = :taxType "
            + "and r.effectiveFrom <= :day and (r.effectiveTo is null or r.effectiveTo >= :day)")
    Optional<RefTaxRate> findEffective(@Param("hsCode") String hsCode, @Param("taxType") String taxType,
            @Param("day") LocalDate day);
}
