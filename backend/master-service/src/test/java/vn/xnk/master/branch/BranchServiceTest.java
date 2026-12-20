package vn.xnk.master.branch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.master.common.MasterEventPublisher;

class BranchServiceTest {

    private static final UUID HCM = UUID.fromString("0190a000-0000-7000-8000-000000000010");

    private BranchRepository branches;
    private BranchService service;

    @BeforeEach
    void setUp() {
        branches = mock(BranchRepository.class);
        service = new BranchService(branches, mock(MasterEventPublisher.class));
    }

    @Test
    void branchManagerListsAllBranchesEvenOutsideItsBranchScope() {
        AccessContext ctx = internal(Set.of("branch:manage"), Set.of(HCM));
        Page<Branch> all = new PageImpl<>(java.util.List.of());
        when(branches.findAll(any(org.springframework.data.domain.Pageable.class))).thenReturn(all);

        service.list(ctx, 0, 20);

        verify(branches).findAll(any(org.springframework.data.domain.Pageable.class));
        verify(branches, never()).findAllScoped(any(), any());
    }

    @Test
    void userWithoutBranchManageStillListsOnlyScopedBranches() {
        AccessContext ctx = internal(Set.of("partner:read"), Set.of(HCM));
        when(branches.findAllScoped(any(), any())).thenReturn(new PageImpl<>(java.util.List.of()));

        service.list(ctx, 0, 20);

        verify(branches).findAllScoped(any(), any());
        verify(branches, never()).findAll(any(org.springframework.data.domain.Pageable.class));
    }

    @Test
    void partnerWithBranchManageStillUsesScope() {
        AccessContext ctx = new AccessContext(UUID.randomUUID(), "sub", Realm.PARTNER,
                Set.of("branch:manage"), Set.of(), Set.of(UUID.randomUUID()), Set.of(), null);
        when(branches.findAllScoped(any(), any())).thenReturn(new PageImpl<>(java.util.List.of()));

        service.list(ctx, 0, 20);

        verify(branches).findAllScoped(any(), any());
        verify(branches, never()).findAll(any(org.springframework.data.domain.Pageable.class));
    }

    private static AccessContext internal(Set<String> permissions, Set<UUID> branchIds) {
        return new AccessContext(UUID.randomUUID(), "sub", Realm.INTERNAL, permissions, branchIds,
                Set.of(), Set.of(), null);
    }
}
