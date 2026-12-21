package vn.xnk.master.identity;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import vn.xnk.common.security.Realm;

/** Hình dạng JSON của danh tính (master-service.yaml, schemas User, Role, ScopeSet, CurrentUser). */
public final class IdentityDtos {

    private IdentityDtos() {
    }

    public record UserCreate(
            @NotNull Realm realm,
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 200) String fullName,
            @Pattern(regexp = "vi|en") String locale,
            UUID partnerId) {
    }

    public record UserUpdate(
            @Size(max = 200) String fullName,
            @Pattern(regexp = "vi|en") String locale,
            UserStatus status) {
    }

    public record UserView(
            UUID id,
            String keycloakSub,
            Realm realm,
            String email,
            String fullName,
            String locale,
            UserStatus status,
            UUID partnerId,
            List<String> roles,
            ScopeSet scopes,
            long version) {
    }

    public record RolesRequest(@NotNull List<String> roles) {
    }

    public record ContractValueLimit(
            @NotBlank @Size(min = 3, max = 3) String currency,
            @NotNull @Positive BigDecimal maxContractValue) {
    }

    public record ScopeSet(
            List<UUID> branchIds,
            List<UUID> partnerIds,
            List<String> currencies,
            @Valid List<ContractValueLimit> contractValueLimits) {

        public ScopeSet {
            branchIds = branchIds == null ? List.of() : List.copyOf(branchIds);
            partnerIds = partnerIds == null ? List.of() : List.copyOf(partnerIds);
            currencies = currencies == null ? List.of() : List.copyOf(currencies);
            contractValueLimits = contractValueLimits == null ? List.of() : List.copyOf(contractValueLimits);
        }
    }

    public record RoleView(String code, String name, Realm realm, String description, List<String> permissions) {
    }

    public record PermissionView(String code, String description, boolean implicit) {
    }

    public record CurrentUser(
            UUID id,
            String fullName,
            Realm realm,
            String locale,
            UUID partnerId,
            List<String> roles,
            List<String> permissions,
            ScopeSet scopes,
            Instant avatarUpdatedAt) {
    }

    /**
     * Phản hồi của {@code /internal/users/{sub}/access-context}. Gồm hình dạng hợp đồng (CurrentUser và
     * computedAt) và các trường phẳng mà {@code AccessContext} của xnk-common đọc (userId, keycloakSub,
     * branchIds, partnerIds, currencies, valueLimits). Hai bộ trường đều có để cả hai bên khớp.
     */
    public record AccessContextView(
            UUID id,
            String fullName,
            Realm realm,
            String locale,
            UUID partnerId,
            List<String> roles,
            List<String> permissions,
            ScopeSet scopes,
            Instant computedAt,
            UUID userId,
            String keycloakSub,
            Set<UUID> branchIds,
            Set<UUID> partnerIds,
            Set<String> currencies,
            Map<String, BigDecimal> valueLimits) {
    }
}
