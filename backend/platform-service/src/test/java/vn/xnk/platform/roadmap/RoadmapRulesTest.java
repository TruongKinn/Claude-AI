package vn.xnk.platform.roadmap;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.xnk.platform.roadmap.RoadmapStatus.BLOCKED;
import static vn.xnk.platform.roadmap.RoadmapStatus.DONE;
import static vn.xnk.platform.roadmap.RoadmapStatus.IN_PROGRESS;
import static vn.xnk.platform.roadmap.RoadmapStatus.REVIEW;
import static vn.xnk.platform.roadmap.RoadmapStatus.TODO;

import org.junit.jupiter.api.Test;

class RoadmapRulesTest {

    @Test
    void statusUpdateCannotFinishOrReopenWork() {
        assertThat(RoadmapRules.checkUpdate(REVIEW, DONE, "ok", false)).isPresent();
        assertThat(RoadmapRules.checkUpdate(DONE, IN_PROGRESS, null, false)).isPresent();
    }

    @Test
    void nextBatchWaitsForApproval() {
        assertThat(RoadmapRules.checkUpdate(TODO, IN_PROGRESS, null, true)).isPresent();
        assertThat(RoadmapRules.checkUpdate(TODO, IN_PROGRESS, null, false)).isEmpty();
    }

    @Test
    void reviewAndBlockedNeedANote() {
        assertThat(RoadmapRules.checkUpdate(IN_PROGRESS, REVIEW, " ", false)).isPresent();
        assertThat(RoadmapRules.checkUpdate(IN_PROGRESS, BLOCKED, null, false)).isPresent();
        assertThat(RoadmapRules.checkUpdate(IN_PROGRESS, REVIEW, "test xanh", false)).isEmpty();
    }

    @Test
    void onlyPendingWorkCanBeReviewedAndRejectionNeedsAReason() {
        assertThat(RoadmapRules.checkReview(TODO, true, null)).isPresent();
        assertThat(RoadmapRules.checkReview(REVIEW, false, "")).isPresent();
        assertThat(RoadmapRules.checkReview(REVIEW, true, null)).isEmpty();
    }
}
