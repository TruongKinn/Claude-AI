package vn.xnk.platform.roadmap;

/** Trạng thái một việc trong roadmap. REVIEW là chờ người duyệt; chỉ duyệt mới sang DONE. */
public enum RoadmapStatus {
    TODO,
    IN_PROGRESS,
    REVIEW,
    BLOCKED,
    DONE
}
