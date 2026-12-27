package vn.xnk.trade.lc;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.Immutable;

/** Một bước trong lịch sử trạng thái L/C. Chỉ thêm: trigger ở V1002 chặn sửa và xóa. */
@Entity
@Immutable
@Table(name = "lc_status_history")
public class LcStatusHistory {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "lc_id", nullable = false)
    private UUID lcId;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 20)
    private LcStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 20)
    private LcStatus toStatus;

    @Column(name = "actor_id", nullable = false)
    private UUID actorId;

    @Column(name = "note", length = 1000)
    private String note;

    @Column(name = "at", nullable = false)
    private Instant at;

    protected LcStatusHistory() {
    }

    public LcStatusHistory(UUID id, UUID lcId, LcStatus fromStatus, LcStatus toStatus, UUID actorId, String note,
            Instant at) {
        this.id = id;
        this.lcId = lcId;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.actorId = actorId;
        this.note = note;
        this.at = at;
    }

    public LcStatus getFromStatus() {
        return fromStatus;
    }

    public LcStatus getToStatus() {
        return toStatus;
    }

    public UUID getActorId() {
        return actorId;
    }

    public String getNote() {
        return note;
    }

    public Instant getAt() {
        return at;
    }
}
