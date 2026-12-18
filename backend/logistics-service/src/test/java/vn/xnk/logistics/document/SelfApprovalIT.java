package vn.xnk.logistics.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import vn.xnk.common.security.AccessContext;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** FR-012, R9: người lập và người nộp không tự duyệt; ràng buộc CHECK ở cơ sở dữ liệu chặn cả khi bỏ qua service. */
class SelfApprovalIT extends LogisticsIntegrationTest {

    private static final Set<String> APPROVER_PERMISSIONS =
            Set.of("document:read", "document:create", "document:submit", "document:approve");

    @Test
    void creatorCannotApproveOwnDocument() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        AccessContext maker = internal(sub(), APPROVER_PERMISSIONS, branch);
        AccessContext submitter = internal(sub(), Set.of("document:read"), branch);
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "SUBMITTED",
                maker.userId(), submitter.userId());

        mvc.perform(approve(doc, register(maker)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SELF_APPROVAL_FORBIDDEN"));
        assertThat(statusOf(doc)).isEqualTo("SUBMITTED");
    }

    @Test
    void submitterCannotApproveDocument() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        AccessContext submitter = internal(sub(), APPROVER_PERMISSIONS, branch);
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "SUBMITTED",
                UUID.randomUUID(), submitter.userId());

        mvc.perform(approve(doc, register(submitter)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SELF_APPROVAL_FORBIDDEN"));
        assertThat(statusOf(doc)).isEqualTo("SUBMITTED");
    }

    @Test
    void differentApproverCanApproveSubmittedDocument() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        AccessContext approver = internal(sub(), APPROVER_PERMISSIONS, branch);
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "SUBMITTED",
                UUID.randomUUID(), UUID.randomUUID());

        mvc.perform(approve(doc, register(approver))).andExpect(status().isOk());
        assertThat(statusOf(doc)).isEqualTo("APPROVED");
    }

    @Test
    void databaseCheckBlocksApprovalByCreatorEvenWithoutServiceLayer() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID creator = UUID.randomUUID();
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "SUBMITTED",
                creator, UUID.randomUUID());

        assertThatThrownBy(() -> jdbc.update(
                "UPDATE document SET status = 'APPROVED', approved_by = created_by WHERE id = ?", doc))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void databaseCheckBlocksApprovalBySubmitterEvenWithoutServiceLayer() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID submitter = UUID.randomUUID();
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "SUBMITTED",
                UUID.randomUUID(), submitter);

        assertThatThrownBy(() -> jdbc.update(
                "UPDATE document SET status = 'APPROVED', approved_by = submitted_by WHERE id = ?", doc))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private MockHttpServletRequestBuilder approve(UUID doc, String token) {
        return post(API + "/documents/{id}/approve", doc)
                .header("Authorization", "Bearer " + token)
                .header("If-Match", "\"0\"")
                .header("Idempotency-Key", UUID.randomUUID().toString());
    }

    private String statusOf(UUID doc) {
        return jdbc.queryForObject("SELECT status FROM document WHERE id = ?", String.class, doc);
    }
}
