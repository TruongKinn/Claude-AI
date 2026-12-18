package vn.xnk.finance.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Bản sao đối tác (data-model.md ref_partner), cập nhật từ partner.changed. */
@Entity
@Table(name = "ref_partner")
public class RefPartner {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "code", nullable = false, length = 40)
    private String code;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "status", nullable = false, length = 10)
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

    public void apply(String newCode, String newName, String newStatus) {
        this.code = newCode;
        this.name = newName;
        this.status = newStatus;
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
