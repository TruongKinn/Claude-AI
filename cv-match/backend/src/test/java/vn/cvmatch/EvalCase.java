package vn.cvmatch;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

record EvalCase(String name, String cv, String jd, List<EvalMetrics.Expected> expected) {
    static List<EvalCase> loadAll() {
        try (var dirs = Files.list(Path.of("../eval/cases"))) {
            return dirs.sorted().map(EvalCase::load).toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static EvalCase load(Path dir) {
        try {
            var expected = JsonMapper.builder().build().readValue(Files.readString(dir.resolve("expected.json")),
                    new TypeReference<List<EvalMetrics.Expected>>() {});
            return new EvalCase(dir.getFileName().toString(), Files.readString(dir.resolve("cv.txt")),
                    Files.readString(dir.resolve("jd.txt")), expected);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
