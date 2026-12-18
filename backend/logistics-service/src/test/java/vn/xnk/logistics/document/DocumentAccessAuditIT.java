package vn.xnk.logistics.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.common.security.AccessContext;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** FR-031, R18: mỗi lượt xem, mỗi lần tải và mỗi lần cấp URL ký trước đều ghi một audit.entry loại ACCESS. */
class DocumentAccessAuditIT extends LogisticsIntegrationTest {

    private static final Set<String> READER = Set.of("document:read", "document:download");

    @Test
    void viewAndSignedUrlEachWriteAnAccessAuditRecord() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID creator = UUID.randomUUID();
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "SUBMITTED", creator,
                creator);
        UUID file = insertFile(doc, 1, "CLEAN", creator);
        AccessContext reader = internal(sub(), READER, branch);
        String token = register(reader);

        long viewsBefore = countAccessAudit(doc);
        mvc.perform(get(API + "/documents/{id}", doc).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        assertThat(countAccessAudit(doc)).isEqualTo(viewsBefore + 1);

        long urlsBefore = countAccessAudit(file);
        mvc.perform(get(API + "/documents/{id}/files/{fileId}/download-url", doc, file)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.url", containsString("X-Amz-Expires=60")));
        assertThat(countAccessAudit(file)).isEqualTo(urlsBefore + 1);
    }

    @Test
    void accessAuditRecordCarriesTheActorAndDocumentScope() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID creator = UUID.randomUUID();
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "DRAFT", creator, null);
        AccessContext reader = internal(sub(), READER, branch);

        mvc.perform(get(API + "/documents/{id}", doc).header("Authorization", "Bearer " + register(reader)))
                .andExpect(status().isOk());

        String payload = jdbc.queryForObject("SELECT payload::text FROM outbox_event WHERE event_type = 'audit.entry' "
                + "AND payload->'payload'->>'kind' = 'ACCESS' AND payload->'payload'->>'entityId' = ? ORDER BY seq DESC LIMIT 1",
                String.class, doc.toString());
        assertThat(payload).contains(reader.userId().toString()).contains(branch.toString());
    }

    @Test
    void partnerWithoutOwnershipGetsNotFoundAndNoAccessRecord() throws Exception {
        UUID branch = insertBranch();
        UUID ownPartner = UUID.randomUUID();
        UUID otherPartner = UUID.randomUUID();
        UUID doc = insertDocument(insertRefOrder(otherPartner, branch, "USD"), otherPartner, branch, "SUBMITTED",
                UUID.randomUUID(), UUID.randomUUID());
        AccessContext stranger = partner(sub(), READER, ownPartner);

        long before = countAccessAudit(doc);
        mvc.perform(get(API + "/documents/{id}", doc).header("Authorization", "Bearer " + register(stranger)))
                .andExpect(status().isNotFound());
        assertThat(countAccessAudit(doc)).isEqualTo(before);
    }
}
