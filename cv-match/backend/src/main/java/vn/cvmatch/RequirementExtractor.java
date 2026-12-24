package vn.cvmatch;

import java.util.List;
import vn.cvmatch.Domain.Requirement;

/** Cách lấy yêu cầu từ tin: AI (mặc định) hoặc mô hình tự huấn luyện. */
public interface RequirementExtractor {
    CvAi.AiResult<List<Requirement>> extract(String jd);
}
