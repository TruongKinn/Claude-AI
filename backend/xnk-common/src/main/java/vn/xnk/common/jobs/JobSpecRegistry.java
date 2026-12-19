package vn.xnk.common.jobs;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Danh sách các {@link JobSpec} của service (mỗi bean một job). Trùng mã job làm ứng dụng dừng khi khởi động. */
@Component
public class JobSpecRegistry {

    private final Map<String, JobSpec> specs;

    public JobSpecRegistry(ObjectProvider<JobSpec> providers) {
        Map<String, JobSpec> byName = new LinkedHashMap<>();
        providers.orderedStream().forEach(spec -> {
            if (byName.putIfAbsent(spec.name(), spec) != null) {
                throw new IllegalStateException("Trùng mã job " + spec.name());
            }
        });
        this.specs = Collections.unmodifiableMap(byName);
    }

    public Collection<JobSpec> all() {
        return specs.values();
    }

    /** Trả về job hoặc 404 nếu không có. */
    public JobSpec require(String name) {
        JobSpec spec = specs.get(name);
        if (spec == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không có job " + name);
        }
        return spec;
    }
}
