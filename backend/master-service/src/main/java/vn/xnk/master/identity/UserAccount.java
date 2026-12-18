package vn.xnk.master.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import vn.xnk.common.security.Realm;
import vn.xnk.master.common.BaseEntity;

/** Tài khoản người dùng (data-model.md, user_account). Không lưu mật khẩu (FR-001). */
@Entity
@Table(name = "user_account")
public class UserAccount extends BaseEntity {

    @Column(name = "keycloak_sub", nullable = false, unique = true, length = 100)
    private String keycloakSub;

    @Enumerated(EnumType.STRING)
    @Column(name = "realm", nullable = false, length = 10)
    private Realm realm;

    @Column(name = "email", nullable = false, length = 254)
    private String email;

    @Column(name = "full_name", nullable = false, length = 200)
    private String fullName;

    @Column(name = "locale", nullable = false, length = 5)
    private String locale;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 10)
    private UserStatus status;

    @Column(name = "partner_id")
    private UUID partnerId;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "user_role",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "role_id"))
    private Set<Role> roles = new HashSet<>();

    protected UserAccount() {
    }

    public UserAccount(UUID id, String keycloakSub, Realm realm, String email, String fullName, String locale,
            UUID partnerId) {
        super(id);
        this.keycloakSub = keycloakSub;
        this.realm = realm;
        this.email = email;
        this.fullName = fullName;
        this.locale = locale;
        this.partnerId = partnerId;
        this.status = UserStatus.ACTIVE;
    }

    public String getKeycloakSub() {
        return keycloakSub;
    }

    public Realm getRealm() {
        return realm;
    }

    public String getEmail() {
        return email;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getLocale() {
        return locale;
    }

    public void setLocale(String locale) {
        this.locale = locale;
    }

    public UserStatus getStatus() {
        return status;
    }

    public void setStatus(UserStatus status) {
        this.status = status;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public Set<Role> getRoles() {
        return roles;
    }
}
