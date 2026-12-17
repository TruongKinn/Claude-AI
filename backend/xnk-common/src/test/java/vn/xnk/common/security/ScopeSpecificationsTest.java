package vn.xnk.common.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ScopeSpecificationsTest {

    private static final UUID HN = UUID.fromString("0194c5e0-0000-7000-8000-000000000001");
    private static final UUID HCM = UUID.fromString("0194c5e0-0000-7000-8000-000000000002");
    private static final UUID HP = UUID.fromString("0194c5e0-0000-7000-8000-000000000003");
    private static final UUID PARTNER_A = UUID.fromString("0194c5e0-0000-7000-8000-00000000000a");
    private static final UUID PARTNER_B = UUID.fromString("0194c5e0-0000-7000-8000-00000000000b");

    private static AccessContext internal(Set<UUID> branches, Set<UUID> partners, Set<String> currencies) {
        return new AccessContext(UUID.randomUUID(), "sub-internal", Realm.INTERNAL,
                Set.of("order:read"), branches, partners, currencies, Map.<String, BigDecimal>of());
    }

    private static AccessContext partner(Set<UUID> partners) {
        return new AccessContext(UUID.randomUUID(), "sub-partner", Realm.PARTNER,
                Set.of("order:read"), Set.of(), partners, Set.of(), Map.<String, BigDecimal>of());
    }

    @Test
    void differentScopeTypesCombineWithAnd() {
        AccessContext ctx = internal(Set.of(HN), Set.of(), Set.of("USD"));

        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "USD")).isTrue();
        // Đúng chi nhánh nhưng sai đồng tiền: bị loại (AND).
        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "EUR")).isFalse();
        // Đúng đồng tiền nhưng sai chi nhánh: bị loại (AND).
        assertThat(ScopeSpecifications.allows(ctx, HCM, PARTNER_A, "USD")).isFalse();
    }

    @Test
    void valuesOfSameScopeTypeCombineWithOr() {
        AccessContext ctx = internal(Set.of(HN, HCM), Set.of(), Set.of("USD", "EUR"));

        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "USD")).isTrue();
        assertThat(ScopeSpecifications.allows(ctx, HCM, PARTNER_A, "EUR")).isTrue();
        assertThat(ScopeSpecifications.allows(ctx, HP, PARTNER_A, "USD")).isFalse();
        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "JPY")).isFalse();
    }

    @Test
    void missingBranchScopeDeniesByDefaultForInternalUsers() {
        AccessContext ctx = internal(Set.of(), Set.of(), Set.of("USD"));

        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "USD")).isFalse();
        assertThat(ScopeSpecifications.isDenyAll(ctx)).isTrue();
    }

    @Test
    void emptyCurrencyScopeMeansNoCurrencyFilter() {
        AccessContext ctx = internal(Set.of(HN), Set.of(), Set.of());

        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "JPY")).isTrue();
        assertThat(ScopeSpecifications.isDenyAll(ctx)).isFalse();
    }

    @Test
    void internalUserWithoutPartnerScopeIsNotFilteredByPartner() {
        AccessContext ctx = internal(Set.of(HN), Set.of(), Set.of());

        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "USD")).isTrue();
        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_B, "USD")).isTrue();
    }

    @Test
    void partnerUserSeesOnlyOwnPartnerAndDoesNotNeedBranchScope() {
        AccessContext ctx = partner(Set.of(PARTNER_A));

        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "USD")).isTrue();
        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_B, "USD")).isFalse();
    }

    @Test
    void partnerUserWithoutPartnerScopeIsDenied() {
        AccessContext ctx = partner(Set.of());

        assertThat(ScopeSpecifications.allows(ctx, HN, PARTNER_A, "USD")).isFalse();
        assertThat(ScopeSpecifications.isDenyAll(ctx)).isTrue();
    }
}
