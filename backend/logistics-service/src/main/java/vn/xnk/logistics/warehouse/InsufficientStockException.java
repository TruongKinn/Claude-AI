package vn.xnk.logistics.warehouse;

/**
 * Xuất vượt tồn (logistics-service.yaml, POST /stock-movements: 422 INSUFFICIENT_STOCK). Mã này chưa có trong
 * {@code ErrorCode} của xnk-common, nên {@link InsufficientStockAdvice} tự trả RFC 9457 với mã đó.
 */
public class InsufficientStockException extends RuntimeException {

    public static final String CODE = "INSUFFICIENT_STOCK";

    public InsufficientStockException(String detail) {
        super(detail);
    }
}
