package vn.xnk.common.web;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.MDC;
import org.springframework.http.MediaType;
import tools.jackson.databind.ObjectMapper;

/** Ghi RFC 9457 trực tiếp từ bộ lọc servlet (bộ lọc chạy trước controller nên không có advice). */
public final class ProblemJsonWriter {

    private static final String TYPE_BASE = "https://xnk.example/problems/";

    private ProblemJsonWriter() {
    }

    public static void write(HttpServletResponse response, ObjectMapper json, ErrorCode code, String detail,
            String instance) throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", URI.create(TYPE_BASE + code.problemSlug()).toString());
        body.put("title", code.problemSlug());
        body.put("status", code.status().value());
        body.put("detail", detail);
        body.put("instance", instance);
        body.put("code", code.name());
        String traceId = MDC.get("traceId");
        if (traceId != null) {
            body.put("traceId", traceId);
        }
        response.setStatus(code.status().value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getWriter().write(json.writeValueAsString(body));
    }
}
