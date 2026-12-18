package vn.xnk.master.partner;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import vn.xnk.master.common.BaseEntity;

/** Người liên hệ của đối tác. Dữ liệu cá nhân, được ẩn khi có yêu cầu xóa (FR-033). */
@Entity
@Table(name = "partner_contact")
public class PartnerContact extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "partner_id", nullable = false)
    private Partner partner;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "email", length = 254)
    private String email;

    @Column(name = "phone", length = 50)
    private String phone;

    protected PartnerContact() {
    }

    public PartnerContact(UUID id, Partner partner, String name, String email, String phone) {
        super(id);
        this.partner = partner;
        this.name = name;
        this.email = email;
        this.phone = phone;
    }

    /** Tên thay thế khi ẩn người liên hệ; cột name không cho phép null. */
    public static final String ANONYMIZED_NAME = "ANONYMIZED";

    /** Ẩn họ tên, email, điện thoại. Dòng vẫn còn để không làm mất tham chiếu. */
    public void anonymize() {
        this.name = ANONYMIZED_NAME;
        this.email = null;
        this.phone = null;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return email;
    }

    public String getPhone() {
        return phone;
    }
}
