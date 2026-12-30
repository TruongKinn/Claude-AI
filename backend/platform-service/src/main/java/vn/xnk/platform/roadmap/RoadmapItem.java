package vn.xnk.platform.roadmap;

import java.time.Instant;
import java.util.List;

/** Một việc trong roadmap. */
public record RoadmapItem(
        String code,
        int phaseNo,
        String phaseName,
        int batchNo,
        String batchName,
        String title,
        int position,
        RoadmapStatus status,
        String agent,
        String note,
        Instant updatedAt,
        List<String> services,
        String criteria,
        String files) {
}
