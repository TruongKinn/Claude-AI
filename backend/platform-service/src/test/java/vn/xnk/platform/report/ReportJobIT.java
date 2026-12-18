package vn.xnk.platform.report;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * T189 (FR-028, FR-034): giới hạn số job đồng thời mỗi người dùng trả 429; tải báo cáo chỉ khi job ở trạng thái
 * {@code DONE} (còn lại 409); job xuất XLSX thật chạy nền và tệp tải về là một bảng tính hợp lệ.
 */
class ReportJobIT extends AbstractPlatformIT {

    private static final String PATH = "/api/platform/v1/report-jobs";

    @Test
    void concurrentJobLimitReturns429UntilAJobFinishes() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID user = Ids.newUuidV7();
        String sub = "sub-report-limit-" + user;
        grant(sub, internalUser(user, sub, Set.of("report:export", "report:view"), Set.of(branch)));

        UUID running1 = insertJob(user, "RUNNING");
        insertJob(user, "RUNNING");

        MvcResult limited = call(MockMvcRequestBuilders.post(PATH)
                .contentType("application/json").content("{\"type\":\"ORDERS\"}"), bearer(sub));
        assertStatus(limited, 429);

        // Một job kết thúc thì giải phóng một chỗ.
        jdbc.update("UPDATE platform.report_job SET status = 'DONE' WHERE id = ?", running1);
        MvcResult accepted = call(MockMvcRequestBuilders.post(PATH)
                .contentType("application/json").content("{\"type\":\"ORDERS\"}"), bearer(sub));
        assertStatus(accepted, 202);
    }

    @Test
    void downloadIsAllowedOnlyWhenJobIsDoneAndExportProducesAWorkbook() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID user = Ids.newUuidV7();
        String sub = "sub-report-dl-" + user;
        grant(sub, internalUser(user, sub, Set.of("report:export", "report:view"), Set.of(branch)));

        UUID queued = insertJob(user, "QUEUED");
        UUID failed = insertJob(user, "FAILED");
        assertStatus(call(MockMvcRequestBuilders.get(PATH + "/" + queued + "/download-url"), bearer(sub)), 409);
        assertStatus(call(MockMvcRequestBuilders.get(PATH + "/" + failed + "/download-url"), bearer(sub)), 409);

        for (int i = 0; i < 3; i++) {
            jdbc.update("""
                    INSERT INTO platform.search_document (id, doc_type, branch_id, partner_id, currency, no, title,
                        status, updated_at)
                    VALUES (?, 'order', ?, ?, 'USD', ?, ?, 'APPROVED', now())
                    """, Ids.newUuidV7(), branch, Ids.newUuidV7(), "DH-R-" + i, "Đơn báo cáo " + i);
        }

        MvcResult created = call(MockMvcRequestBuilders.post(PATH)
                .contentType("application/json").content("{\"type\":\"ORDERS\"}"), bearer(sub));
        assertStatus(created, 202);
        String jobId = JSON.readTree(created.getResponse().getContentAsString()).path("id").asString();

        await("job báo cáo DONE", Duration.ofSeconds(90), () -> {
            try {
                MvcResult poll = call(MockMvcRequestBuilders.get(PATH + "/" + jobId), bearer(sub));
                String status = JSON.readTree(poll.getResponse().getContentAsString()).path("status").asString();
                return "DONE".equals(status) || "FAILED".equals(status);
            } catch (Exception ex) {
                return false;
            }
        });

        MvcResult job = call(MockMvcRequestBuilders.get(PATH + "/" + jobId), bearer(sub));
        assertThat(JSON.readTree(job.getResponse().getContentAsString()).path("status").asString()).isEqualTo("DONE");

        MvcResult download = call(MockMvcRequestBuilders.get(PATH + "/" + jobId + "/download-url"), bearer(sub));
        assertStatus(download, 200);
        JsonNode body = JSON.readTree(download.getResponse().getContentAsString());
        String url = body.path("url").asString();
        assertThat(url).contains("xnk-reports");
        assertThat(Instant.parse(body.path("expiresAt").asString()))
                .isBefore(Instant.now().plusSeconds(90));

        HttpResponse<byte[]> file = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create(url)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(file.statusCode()).isEqualTo(200);
        // Tệp XLSX là gói ZIP, bắt đầu bằng "PK".
        assertThat(file.body()[0]).isEqualTo((byte) 'P');
        assertThat(file.body()[1]).isEqualTo((byte) 'K');
    }

    @Test
    void userCannotSeeOrDownloadAnotherUsersJob() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID owner = Ids.newUuidV7();
        UUID other = Ids.newUuidV7();
        String ownerSub = "sub-report-owner-" + owner;
        String otherSub = "sub-report-other-" + other;
        grant(ownerSub, internalUser(owner, ownerSub, Set.of("report:export", "report:view"), Set.of(branch)));
        grant(otherSub, internalUser(other, otherSub, Set.of("report:export", "report:view"), Set.of(branch)));
        UUID job = insertJob(owner, "DONE");

        assertStatus(call(MockMvcRequestBuilders.get(PATH + "/" + job), bearer(otherSub)), 404);
        assertStatus(call(MockMvcRequestBuilders.get(PATH + "/" + job + "/download-url"), bearer(otherSub)), 404);
    }

    private UUID insertJob(UUID requestedBy, String status) {
        UUID id = Ids.newUuidV7();
        jdbc.update("""
                INSERT INTO platform.report_job (id, requested_by, type, params, status, created_at)
                VALUES (?, ?, 'ORDERS', '{}'::jsonb, ?, now())
                """, id, requestedBy, status);
        return id;
    }
}
