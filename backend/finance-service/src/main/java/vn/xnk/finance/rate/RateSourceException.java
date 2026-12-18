package vn.xnk.finance.rate;

/** Nguồn tỷ giá không trả lời hoặc trả dữ liệu lỗi. Job mang sang tỷ giá gần nhất thay vì ghi rỗng (R13). */
public class RateSourceException extends RuntimeException {

    public RateSourceException(String message) {
        super(message);
    }
}
