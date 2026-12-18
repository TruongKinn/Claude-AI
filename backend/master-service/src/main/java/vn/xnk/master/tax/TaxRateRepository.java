package vn.xnk.master.tax;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaxRateRepository extends JpaRepository<TaxRate, UUID>, JpaSpecificationExecutor<TaxRate> {

    /** Thuế suất đang hiệu lực của mã HS và loại thuế vào một ngày (hai đầu khoảng bao gồm). */
    @Query("select t from TaxRate t where t.hsCode = :hsCode and t.taxType = :taxType "
            + "and t.effectiveFrom <= :day and (t.effectiveTo is null or t.effectiveTo >= :day)")
    Optional<TaxRate> findEffective(@Param("hsCode") String hsCode, @Param("taxType") String taxType,
            @Param("day") LocalDate day);

    /** Các khoảng đã có của một cặp (mã HS, loại thuế), dùng để kiểm chồng lấn trước khi ghi. */
    List<TaxRate> findAllByHsCodeAndTaxType(String hsCode, String taxType);
}
