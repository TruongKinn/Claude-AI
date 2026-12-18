package vn.xnk.master.partner;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.master.common.BaseEntity;

/**
 * Đối tác (data-model.md, partner). {@code taxNoEnc} và {@code bankAccountEnc} là bản mã hóa mức cột (FR-032).
 * {@code partnerId} là ánh xạ chỉ đọc của cùng cột {@code id}, để {@code ScopeSpecifications} lọc theo phạm vi đối tác.
 */
@Entity
@Table(name = "partner")
public class Partner extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true, length = 30)
    private String code;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "country", nullable = false, length = 2)
    private String country;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 10)
    private PartnerType type;

    @Column(name = "address", length = 300)
    private String address;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "default_currency", length = 3)
    private String defaultCurrency;

    @Column(name = "tax_no_enc")
    private String taxNoEnc;

    @Column(name = "bank_account_enc")
    private String bankAccountEnc;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 12)
    private PartnerStatus status;

    @Column(name = "anonymized_at")
    private Instant anonymizedAt;

    @Column(name = "id", insertable = false, updatable = false)
    private UUID partnerId;

    @OneToMany(mappedBy = "partner", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PartnerContact> contacts = new ArrayList<>();

    protected Partner() {
    }

    public Partner(UUID id, String code, String name, String country, PartnerType type) {
        super(id);
        this.code = code;
        this.name = name;
        this.country = country;
        this.type = type;
        this.status = PartnerStatus.ACTIVE;
    }

    public void update(String name, String country, PartnerType type, String address, String defaultCurrency) {
        this.name = name;
        this.country = country;
        this.type = type;
        this.address = address;
        this.defaultCurrency = defaultCurrency;
    }

    public void replaceEncryptedSecrets(String taxNoEnc, String bankAccountEnc) {
        this.taxNoEnc = taxNoEnc;
        this.bankAccountEnc = bankAccountEnc;
    }

    /**
     * Ẩn dữ liệu cá nhân (FR-033): xóa số thuế, tài khoản ngân hàng và địa chỉ, ẩn người liên hệ, đặt trạng thái
     * ANONYMIZED. Giữ nguyên mã, tên và chính dòng đối tác để mọi tham chiếu (chứng từ, tài khoản) vẫn hợp lệ.
     */
    public void anonymize(Instant at) {
        this.taxNoEnc = null;
        this.bankAccountEnc = null;
        this.address = null;
        this.status = PartnerStatus.ANONYMIZED;
        this.anonymizedAt = at;
        contacts.forEach(PartnerContact::anonymize);
    }

    public void replaceContacts(List<PartnerContact> newContacts) {
        contacts.clear();
        contacts.addAll(newContacts);
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public String getCountry() {
        return country;
    }

    public PartnerType getType() {
        return type;
    }

    public String getAddress() {
        return address;
    }

    public String getDefaultCurrency() {
        return defaultCurrency;
    }

    public String getTaxNoEnc() {
        return taxNoEnc;
    }

    public String getBankAccountEnc() {
        return bankAccountEnc;
    }

    public PartnerStatus getStatus() {
        return status;
    }

    public void setStatus(PartnerStatus status) {
        this.status = status;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public List<PartnerContact> getContacts() {
        return contacts;
    }
}
