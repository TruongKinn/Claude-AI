package vn.xnk.platform.workflow;

import java.util.List;
import java.util.UUID;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import vn.xnk.common.security.ServiceTokenProvider;
import vn.xnk.common.security.XnkSecurityProperties;

/** Đọc nước của đối tác và thị trường của chi nhánh từ master-service bằng token dịch vụ. */
@Component
public class MasterRefClient {

    private static final ParameterizedTypeReference<List<BranchRef>> BRANCHES = new ParameterizedTypeReference<>() {
    };

    private final RestClient client;
    private final ServiceTokenProvider tokens;

    public MasterRefClient(RestClient.Builder builder, XnkSecurityProperties props, ServiceTokenProvider tokens) {
        this.client = builder.baseUrl(props.masterBaseUrl()).build();
        this.tokens = tokens;
    }

    public record BranchRef(UUID id, String code, String countryCode, String timezone) {
    }

    private record PartnerCountry(String country) {
    }

    public String partnerCountry(UUID partnerId) {
        PartnerCountry result = client.get().uri("/internal/workflow-refs/partners/{id}", partnerId)
                .headers(h -> h.setBearerAuth(tokens.token()))
                .retrieve().body(PartnerCountry.class);
        return result == null ? null : result.country();
    }

    public List<BranchRef> branches() {
        List<BranchRef> result = client.get().uri("/internal/workflow-refs/branches")
                .headers(h -> h.setBearerAuth(tokens.token()))
                .retrieve().body(BRANCHES);
        return result == null ? List.of() : result;
    }
}
