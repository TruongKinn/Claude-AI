package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.cvmatch.CvAi.AiResult;

@IntegrationTest
@TestPropertySource(properties = "cvmatch.extractor=local")
class LocalExtractorModeTest {
    @Autowired AnalysisService service;
    @MockitoBean CvAi ai;
    @MockitoBean ClassifierClient classifier;

    @Test void localModeSkipsLlmExtraction() {
        when(classifier.classify(any())).thenReturn(List.of("MUST"));
        when(ai.matchEvidence(any(), any())).thenReturn(new AiResult<>(List.of(), 1, 1));
        when(ai.suggest(any(), any())).thenReturn(new AiResult<>(List.of(), 0, 0));
        assertThat(service.analyze(Pdfs.with("Java"), "Need Java").skills()).hasSize(1);
        verify(ai, never()).extractRequirements(any());
    }
}
