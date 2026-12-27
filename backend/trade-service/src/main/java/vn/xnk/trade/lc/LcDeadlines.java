package vn.xnk.trade.lc;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;

/**
 * Tính hạn của L/C và mốc nhắc (thiết kế F6). Thuần Java, mọi ngày là ngày nghiệp vụ Asia/Ho_Chi_Minh.
 */
public final class LcDeadlines {

    /** Các mốc nhắc, từ gần nhất tới xa nhất (số ngày còn lại). */
    private static final int[] MILESTONES = {0, 1, 3, 7};

    /** Hạn đã qua tối đa chừng này ngày thì vẫn được nhắc bù một lần; lâu hơn thì bỏ qua để không dồn thông báo. */
    static final int CATCH_UP_DAYS = 7;

    public record Deadline(LcDeadlineType type, LocalDate date) {
    }

    private LcDeadlines() {
    }

    /** Ngày sớm hơn giữa ngày hết hạn và ngày giao hàng + số ngày xuất trình; null khi chưa giao hàng. */
    public static LocalDate presentation(LocalDate expiry, LocalDate shipped, int presentationDays) {
        if (shipped == null) {
            return null;
        }
        LocalDate byShipment = shipped.plusDays(presentationDays);
        return byShipment.isBefore(expiry) ? byShipment : expiry;
    }

    /**
     * Các hạn còn phải theo dõi: giao hàng khi ISSUED và chưa giao; xuất trình khi ISSUED hoặc DISCREPANT và đã giao;
     * hết hạn khi ISSUED hoặc DISCREPANT. Trạng thái khác không còn hạn nào.
     */
    public static List<Deadline> open(LetterOfCredit lc) {
        LcStatus status = lc.getStatus();
        if (status != LcStatus.ISSUED && status != LcStatus.DISCREPANT) {
            return List.of();
        }
        List<Deadline> open = new ArrayList<>();
        if (lc.getShippedDate() != null) {
            open.add(new Deadline(LcDeadlineType.PRESENTATION,
                    presentation(lc.getExpiryDate(), lc.getShippedDate(), lc.getPresentationDays())));
        } else if (status == LcStatus.ISSUED) {
            open.add(new Deadline(LcDeadlineType.LATEST_SHIPMENT, lc.getLatestShipmentDate()));
        }
        open.add(new Deadline(LcDeadlineType.EXPIRY, lc.getExpiryDate()));
        return open;
    }

    /** Hạn sớm nhất, kể cả khi đã quá; cùng ngày thì ưu tiên theo thứ tự khai báo của loại hạn. */
    public static Optional<Deadline> next(LetterOfCredit lc) {
        return open(lc).stream().min(Comparator.comparing(Deadline::date).thenComparing(Deadline::type));
    }

    /**
     * Mốc nhắc áp dụng khi còn {@code daysLeft} ngày: mốc nhỏ nhất không nhỏ hơn số ngày còn lại. Nhờ vậy một mốc bị lỡ
     * được gửi ở lần chạy sau, và mỗi hạn có tối đa một nhắc mỗi lần chạy. Hạn vừa qua
     * trong {@link #CATCH_UP_DAYS} ngày dùng mốc 0: chỉ gửi bù khi mốc 0 chưa gửi. Còn trên 7 ngày hoặc qua lâu hơn: rỗng.
     */
    public static OptionalInt milestone(long daysLeft) {
        if (daysLeft < -CATCH_UP_DAYS) {
            return OptionalInt.empty();
        }
        for (int milestone : MILESTONES) {
            if (daysLeft <= milestone) {
                return OptionalInt.of(milestone);
            }
        }
        return OptionalInt.empty();
    }
}
