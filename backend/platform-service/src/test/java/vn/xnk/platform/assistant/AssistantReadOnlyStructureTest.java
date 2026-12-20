package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.File;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.net.URL;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;

/** Rào chắn cấu trúc cho trợ lý chỉ đọc: kênh duy nhất sang service đích là {@code DownstreamClient.get}. */
class AssistantReadOnlyStructureTest {

    private static final String TOOLS_PACKAGE = "vn.xnk.platform.assistant.tools";
    private static final Set<String> HTTP_CLIENTS = Set.of(
            "org.springframework.web.client.RestClient",
            "org.springframework.web.client.RestTemplate",
            "org.springframework.web.reactive.function.client.WebClient");

    @Test
    void downstreamClientExposesOnlyGetAsPublicMethod() {
        Set<String> names = new TreeSet<>();
        for (Method m : DownstreamClient.class.getDeclaredMethods()) {
            if (Modifier.isPublic(m.getModifiers()) && !m.isSynthetic()) {
                names.add(m.getName());
            }
        }
        assertThat(names).containsExactly("get");
    }

    @Test
    void noToolClassDependsOnAnHttpClient() throws Exception {
        List<Class<?>> classes = toolClasses();
        assertThat(classes).isNotEmpty();
        for (Class<?> c : classes) {
            List<Class<?>> used = new ArrayList<>();
            for (Field f : c.getDeclaredFields()) {
                used.add(f.getType());
            }
            for (Constructor<?> k : c.getDeclaredConstructors()) {
                used.addAll(List.of(k.getParameterTypes()));
            }
            for (Method m : c.getDeclaredMethods()) {
                used.add(m.getReturnType());
                used.addAll(List.of(m.getParameterTypes()));
            }
            assertThat(used).as("%s", c.getName()).extracting(Class::getName).doesNotContainAnyElementsOf(HTTP_CLIENTS);
        }
    }

    private static List<Class<?>> toolClasses() throws Exception {
        List<Class<?>> out = new ArrayList<>();
        Enumeration<URL> roots = Thread.currentThread().getContextClassLoader()
                .getResources(TOOLS_PACKAGE.replace('.', '/'));
        while (roots.hasMoreElements()) {
            File dir = new File(roots.nextElement().toURI());
            File[] files = dir.listFiles((d, n) -> n.endsWith(".class"));
            if (files == null) {
                continue;
            }
            for (File f : files) {
                String simple = f.getName().substring(0, f.getName().length() - ".class".length());
                out.add(Class.forName(TOOLS_PACKAGE + "." + simple, false,
                        Thread.currentThread().getContextClassLoader()));
            }
        }
        return out;
    }
}
