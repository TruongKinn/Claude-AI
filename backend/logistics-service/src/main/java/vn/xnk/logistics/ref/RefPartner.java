package vn.xnk.logistics.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Bản sao đối tác (partner.changed). Không chứa mã số thuế hay tài khoản ngân hàng (events.md). */
@Entity
@Table(name = "ref_partner")
public class RefPartner {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "code", nullable = false, length = 30)
    private String code;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "status", nullable = false, length = 12)
    private String status;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RefPartner() {
    }

    public RefPartner(UUID id, String code, String name, String status) {
        this.id = id;
        this.code = code;
        this.name = name;
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public void apply(String code, String name, String status) {
        this.code = code;
        this.name = name;
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public String getStatus() {
        return status;
    }
}
