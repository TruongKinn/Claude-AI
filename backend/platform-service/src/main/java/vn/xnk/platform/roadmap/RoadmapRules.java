package vn.xnk.platform.roadmap;

import java.util.Optional;

/** Luật chuyển trạng thái (hàm thuần). Trả về lý do từ chối, hoặc rỗng nếu hợp lệ. */
public final class RoadmapRules {

    private RoadmapRules() {
    }

    /**
     * Cập nhật tiến độ. {@code earlierBatchOpen}: còn việc chưa DONE ở đợt trước, khi đó không được bắt đầu hay nộp duyệt.
     */
    public static Optional<String> checkUpdate(RoadmapStatus from, RoadmapStatus to, String note,
            boolean earlierBatchOpen) {
        if (to == RoadmapStatus.DONE) {
            return Optional.of("Chỉ thao tác duyệt mới chuyển việc sang DONE");
        }
        if (from == RoadmapStatus.DONE) {
            return Optional.of("Việc đã duyệt xong, không đổi được");
        }
        if (earlierBatchOpen && (to == RoadmapStatus.IN_PROGRESS || to == RoadmapStatus.REVIEW)) {
            return Optional.of("Đợt trước chưa được duyệt hết");
        }
        if ((to == RoadmapStatus.REVIEW || to == RoadmapStatus.BLOCKED) && isBlank(note)) {
            return Optional.of("Cần ghi bằng chứng (REVIEW) hoặc lý do (BLOCKED)");
        }
        return Optional.empty();
    }

    /** Duyệt hoặc trả lại: chỉ từ REVIEW; trả lại phải có lý do. */
    public static Optional<String> checkReview(RoadmapStatus from, boolean approve, String comment) {
        if (from != RoadmapStatus.REVIEW) {
            return Optional.of("Việc không ở trạng thái chờ duyệt");
        }
        if (!approve && isBlank(comment)) {
            return Optional.of("Trả lại phải ghi lý do");
        }
        return Optional.empty();
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
