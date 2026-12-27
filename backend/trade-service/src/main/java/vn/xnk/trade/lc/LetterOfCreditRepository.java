package vn.xnk.trade.lc;

import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.xnk.common.security.ScopedRepository;

/** L/C đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-004). */
public interface LetterOfCreditRepository
        extends JpaRepository<LetterOfCredit, UUID>, ScopedRepository<LetterOfCredit, UUID> {

    /** Khóa dòng để sửa; người gọi phải kiểm phạm vi trước. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from LetterOfCredit l where l.id = :id")
    Optional<LetterOfCredit> lockById(@Param("id") UUID id);

    /** Khóa mọi L/C của hợp đồng theo thứ tự id. Chỉ dùng cho consumer nội bộ (không theo phạm vi). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from LetterOfCredit l where l.contractId = :contractId order by l.id")
    List<LetterOfCredit> lockByContractId(@Param("contractId") UUID contractId);

    /**
     * Id các L/C có thể còn hạn cần nhắc, theo lô. Ngày hết hạn là hạn muộn nhất của L/C, nên L/C hết hạn trước
     * {@code expiryFrom} không còn gì để nhắc. Chỉ dùng cho job nội bộ (không theo phạm vi).
     */
    @Query("""
            select l.id from LetterOfCredit l
            where l.status in :statuses and l.expiryDate >= :expiryFrom and l.id > :afterId
            order by l.id""")
    List<UUID> findReminderCandidates(@Param("statuses") Collection<LcStatus> statuses,
            @Param("expiryFrom") LocalDate expiryFrom, @Param("afterId") UUID afterId, Limit limit);
}
