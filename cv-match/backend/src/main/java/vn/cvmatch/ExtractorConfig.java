package vn.cvmatch;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ExtractorConfig {
    @Bean
    @ConditionalOnProperty(name = "cvmatch.extractor", havingValue = "llm", matchIfMissing = true)
    RequirementExtractor llmExtractor(CvAi ai) {
        return ai::extractRequirements;
    }

    @Bean
    @ConditionalOnProperty(name = "cvmatch.extractor", havingValue = "local")
    RequirementExtractor localExtractor(ClassifierClient client) {
        return new LocalRequirementExtractor(client);
    }
}
