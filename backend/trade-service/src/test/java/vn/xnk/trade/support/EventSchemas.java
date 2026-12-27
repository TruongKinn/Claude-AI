package vn.xnk.trade.support;

import com.networknt.schema.Schema;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import tools.jackson.databind.ObjectMapper;

/** Kiểm envelope sự kiện với JSON Schema trong xnk-common ({@code /events/<loại>.v1.json}). */
public final class EventSchemas {

    private static final ObjectMapper JSON = new ObjectMapper();

    private EventSchemas() {
    }

    /** Danh sách lỗi; rỗng là hợp lệ. */
    public static List<?> errors(String eventType, String envelope) throws IOException {
        SchemaRegistry registry = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);
        try (InputStream in = EventSchemas.class.getResourceAsStream("/events/" + eventType + ".v1.json")) {
            Schema schema = registry.getSchema(JSON.readTree(in));
            return schema.validate(JSON.readTree(envelope));
        }
    }
}
