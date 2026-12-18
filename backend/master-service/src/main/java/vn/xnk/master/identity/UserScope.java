package vn.xnk.master.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.UUID;
import vn.xnk.master.common.BaseEntity;

/** Một dòng phạm vi của người dùng: chi nhánh, đối tác hoặc đồng tiền (data-model.md, user_scope). */
@Entity
@Table(name = "user_scope")
public class UserScope extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private UserAccount user;

    @Enumerated(EnumType.STRING)
    @Column(name = "scope_type", nullable = false, length = 10)
    private ScopeType scopeType;

    @Column(name = "scope_value", nullable = false, length = 100)
    private String scopeValue;

    @Column(name = "valid_from")
    private LocalDate validFrom;

    @Column(name = "valid_to")
    private LocalDate validTo;

    protected UserScope() {
    }

    public UserScope(UUID id, UserAccount user, ScopeType scopeType, String scopeValue) {
        super(id);
        this.user = user;
        this.scopeType = scopeType;
        this.scopeValue = scopeValue;
    }

    public UserAccount getUser() {
        return user;
    }

    public ScopeType getScopeType() {
        return scopeType;
    }

    public String getScopeValue() {
        return scopeValue;
    }

    public LocalDate getValidFrom() {
        return validFrom;
    }

    public LocalDate getValidTo() {
        return validTo;
    }
}
