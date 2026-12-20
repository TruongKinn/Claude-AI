package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AssignableTypeFilter;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

/** Dựng ToolRegistry từ chính các @Component công cụ thật: phải có đúng mười công cụ. */
class ToolWiringTest {

    @Test
    void registryBuiltFromRealComponentsHoldsExactlyTheTenTools() throws Exception {
        var scanner = new ClassPathScanningCandidateComponentProvider(true);
        scanner.addIncludeFilter(new AssignableTypeFilter(AssistantTool.class));
        var runner = new ApplicationContextRunner()
                .withBean(DownstreamClient.class, () -> mock(DownstreamClient.class))
                .withBean(ObjectMapper.class, ObjectMapper::new)
                .withBean(AssistantProperties.class, () -> new AssistantProperties("k", "m", "http://c", 5, 8000, 20,
                        4000, "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gk", "gm", "http://g", ""))
                .withBean(ToolRegistry.class);
        for (BeanDefinition def : scanner.findCandidateComponents("vn.xnk.platform.assistant.tools")) {
            runner = runner.withBean((Class<Object>) Class.forName(def.getBeanClassName()));
        }

        runner.run(ctx -> {
            assertThat(ctx).hasNotFailed();
            assertThat(ctx.getBean(ToolRegistry.class).specs()).extracting(ToolSpec::name)
                    .containsExactlyInAnyOrder("search_contracts", "get_contract", "search_orders", "get_order",
                            "get_account_summary", "lookup_exchange_rate", "search_shipments", "get_shipment", "search_products", "draft_order");
        });
    }
}
