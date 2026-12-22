package vn.xnk.master.workflow;

import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.identity.InternalCallerGuard;
import vn.xnk.master.identity.ServiceAccountOnly;

/**
 * Dữ liệu tham chiếu cho bộ máy quy trình ở platform-service: nước của đối tác và thị trường của chi nhánh.
 * Không mở ra ngoài Nginx; chỉ token dịch vụ nội bộ.
 */
@RestController
@RequestMapping("/internal/workflow-refs")
public class InternalWorkflowRefController {

    private final JdbcTemplate jdbc;
    private final InternalCallerGuard guard;

    public InternalWorkflowRefController(JdbcTemplate jdbc, InternalCallerGuard guard) {
        this.jdbc = jdbc;
        this.guard = guard;
    }

    public record PartnerCountry(String country) {
    }

    public record BranchRef(UUID id, String code, String countryCode, String timezone) {
    }

    @GetMapping("/partners/{id}")
    @ServiceAccountOnly
    public PartnerCountry getWorkflowPartner(@PathVariable UUID id) {
        guard.requireServiceCaller();
        return jdbc.query("SELECT country FROM partner WHERE id = ?",
                        (rs, n) -> new PartnerCountry(rs.getString("country").trim()), id)
                .stream().findFirst()
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đối tác"));
    }

    @GetMapping("/branches")
    @ServiceAccountOnly
    public List<BranchRef> listWorkflowBranches() {
        guard.requireServiceCaller();
        return jdbc.query("SELECT id, code, country_code, timezone FROM branch WHERE status = 'ACTIVE' ORDER BY code",
                (rs, n) -> new BranchRef(rs.getObject("id", UUID.class), rs.getString("code"),
                        rs.getString("country_code").trim(), rs.getString("timezone")));
    }
}
