package vn.xnk.logistics.demurrage;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Tính phí lưu container (thiết kế 2026-12-26, F2). Thuần logic: mọi ngày do người gọi truyền vào theo giờ Việt Nam.
 * <ul>
 *   <li>Demurrage: bắt đầu từ ngày {@code ata}, dừng khi lấy container khỏi cảng.</li>
 *   <li>Detention: bắt đầu từ ngày lấy container khỏi cảng, dừng khi trả vỏ.</li>
 *   <li>Ngày miễn phí cuối = ngày bắt đầu + số ngày miễn phí − 1.</li>
 *   <li>Số ngày tính phí = max(0, ngày dừng hoặc hôm nay − ngày miễn phí cuối).</li>
 * </ul>
 */
public final class StorageChargeCalculator {

    /** Còn từ 0 đến số ngày này thì là sắp hết hạn. */
    public static final int EXPIRING_DAYS = 3;

    /**
     * @param lastFreeDate    null khi chưa bắt đầu
     * @param daysLeft        số ngày còn lại tới ngày miễn phí cuối, âm khi đã quá; null khi chưa bắt đầu hoặc đã dừng
     * @param estimatedAmount null khi chưa có đơn giá
     */
    public record Result(StorageState state, LocalDate lastFreeDate, Integer daysLeft, int chargeableDays,
            BigDecimal estimatedAmount) {
    }

    private StorageChargeCalculator() {
    }

    /**
     * @param start     ngày bắt đầu tính, null nếu chưa bắt đầu
     * @param stop      ngày dừng, null nếu còn chạy
     * @param dailyRate đơn giá mỗi ngày, null nếu chưa có
     */
    public static Result calculate(LocalDate start, LocalDate stop, int freeDays, BigDecimal dailyRate,
            LocalDate today) {
        if (start == null) {
            return new Result(StorageState.NOT_STARTED, null, null, 0, amount(0, dailyRate));
        }
        LocalDate lastFreeDate = start.plusDays(freeDays - 1L);
        LocalDate until = stop == null ? today : stop;
        int chargeableDays = (int) Math.max(0, ChronoUnit.DAYS.between(lastFreeDate, until));
        BigDecimal amount = amount(chargeableDays, dailyRate);
        if (stop != null) {
            return new Result(StorageState.STOPPED, lastFreeDate, null, chargeableDays, amount);
        }
        int daysLeft = (int) ChronoUnit.DAYS.between(today, lastFreeDate);
        StorageState state;
        if (daysLeft < 0) {
            state = StorageState.EXCEEDED;
        } else if (daysLeft <= EXPIRING_DAYS) {
            state = StorageState.EXPIRING;
        } else {
            state = StorageState.RUNNING;
        }
        return new Result(state, lastFreeDate, daysLeft, chargeableDays, amount);
    }

    /**
     * Đã dừng nhưng không biết ngày dừng (thiếu mốc): không tính số ngày và không ước tính tiền, để số liệu không tăng
     * theo hôm nay.
     */
    public static Result stoppedOnUnknownDate(LocalDate start, int freeDays) {
        return new Result(StorageState.STOPPED, start.plusDays(freeDays - 1L), null, 0, null);
    }

    private static BigDecimal amount(int days, BigDecimal dailyRate) {
        return dailyRate == null ? null : dailyRate.multiply(BigDecimal.valueOf(days));
    }
}
