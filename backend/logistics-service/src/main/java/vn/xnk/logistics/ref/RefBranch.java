package vn.xnk.logistics.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Bản sao chi nhánh (branch.changed). */
@Entity
@Table(name = "ref_branch")
public class RefBranch {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "code", nullable = false, length = 20)
    private String code;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "timezone", nullable = false, length = 50)
    private String timezone;

    @Column(name = "status", nullable = false, length = 10)
    private String status;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RefBranch() {
    }

    public RefBranch(UUID id, String code, String name, String timezone, String status) {
        this.id = id;
        this.code = code;
        this.name = name;
        this.timezone = timezone;
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public void apply(String code, String name, String timezone, String status) {
        this.code = code;
        this.name = name;
        this.timezone = timezone;
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getCode() {
        return code;
    }
}
