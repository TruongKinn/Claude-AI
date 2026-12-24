package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import vn.cvmatch.CvAi.AiResult;
import vn.cvmatch.Domain.Evidence;
import vn.cvmatch.Domain.Importance;
import vn.cvmatch.Domain.Requirement;

@IntegrationTest
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class AnalysisApiTest {
    private static final String JD = "Need Java. Need Kubernetes. Prefer Kafka. SECRETJD";
    private static final String CV = "Java and Kafka SECRETCV";

    @Autowired MockMvc mvc;
    @MockitoBean CvAi ai;

    @BeforeEach void stubs() {
        when(ai.extractRequirements(any())).thenReturn(new AiResult<>(List.of(
                new Requirement("Java", Importance.MUST, "Need Java"),
                new Requirement("Kubernetes", Importance.MUST, "Need Kubernetes"),
                new Requirement("Kafka", Importance.NICE, "Prefer Kafka")), 10, 1));
        when(ai.matchEvidence(any(), any())).thenReturn(new AiResult<>(List.of(
                new Evidence("Java", true, "Java"), new Evidence("Kafka", true, "Kafka")), 20, 2));
        when(ai.suggest(any(), any())).thenReturn(new AiResult<>(List.of("Học Kubernetes"), 30, 3));
    }

    private ResultActions post(byte[] pdf, String jd) throws Exception {
        return mvc.perform(multipart("/api/analyses")
                .file(new MockMultipartFile("cv", "cv.pdf", "application/pdf", pdf))
                .param("jd", jd));
    }

    @Test void returnsScoreSkillsAndUsage() throws Exception {
        post(Pdfs.with(CV), JD).andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(60))
                .andExpect(jsonPath("$.skills.length()").value(3))
                .andExpect(jsonPath("$.suggestions[0]").value("Học Kubernetes"))
                .andExpect(jsonPath("$.usage.inputTokens").value(60))
                .andExpect(jsonPath("$.usage.outputTokens").value(6))
                .andExpect(jsonPath("$.usage.estimatedCostUsd").doesNotExist());
    }

    @Test void blankJdRejected() throws Exception {
        post(Pdfs.with(CV), "  ").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("JD_INVALID"));
        verifyNoInteractions(ai);
    }

    @Test void jdOver20000Rejected() throws Exception {
        post(Pdfs.with(CV), "a".repeat(20_001)).andExpect(status().isBadRequest());
    }

    @Test void noVerifiableRequirement() throws Exception {
        post(Pdfs.with(CV), "tin không liên quan").andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("NO_REQUIREMENTS"));
    }

    @Test void missingFileIsBadRequest() throws Exception {
        mvc.perform(multipart("/api/analyses").param("jd", JD))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_FILE"));
    }

    @Test void oversizeUploadRejected() throws Exception {
        post(new byte[5 * 1024 * 1024 + 1], JD).andExpect(status().is(413))
                .andExpect(jsonPath("$.code").value("FILE_TOO_LARGE"));
    }

    @Test void corsOnlyFrontendOrigin() throws Exception {
        mvc.perform(options("/api/analyses").header("Origin", "http://localhost:4202")
                .header("Access-Control-Request-Method", "POST")).andExpect(status().isOk());
        mvc.perform(options("/api/analyses").header("Origin", "http://evil.example")
                .header("Access-Control-Request-Method", "POST")).andExpect(status().isForbidden());
    }

    @Test void logsNeverContainContent(CapturedOutput out) throws Exception {
        post(Pdfs.with(CV), JD).andExpect(status().isOk());
        assertThat(out.getAll()).contains("analysis millis=").doesNotContain("SECRETCV", "SECRETJD");
    }

    @Test void foreignHostIsRejectedEvenWithMatchingOrigin() throws Exception {
        mvc.perform(multipart("/api/analyses").param("jd", JD)
                .header("Host", "evil.example:8095").header("Origin", "http://evil.example:8095"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(ai);
    }

    @Test void devProxyHostIsAccepted() throws Exception {
        mvc.perform(multipart("/api/analyses")
                .file(new MockMultipartFile("cv", "cv.pdf", "application/pdf", Pdfs.with(CV)))
                .param("jd", JD).header("Host", "localhost:4202")).andExpect(status().isOk());
    }

}
