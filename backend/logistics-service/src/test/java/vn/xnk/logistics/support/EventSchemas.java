package vn.xnk.logistics.support;

import com.networknt.schema.Error;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Kiểm envelope sự kiện theo JSON Schema trong xnk-common (contracts/events.md mục 6). */
public final class EventSchemas {

    private static final ObjectMapper JSON = new ObjectMapper();

    private EventSchemas() {
    }

    public static List<Error> validate(String eventType, JsonNode envelope) throws IOException {
        SchemaRegistry registry = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);
        try (InputStream in = EventSchemas.class.getResourceAsStream("/events/" + eventType + ".v1.json")) {
            return registry.getSchema(JSON.readTree(in)).validate(envelope);
        }
    }
}
