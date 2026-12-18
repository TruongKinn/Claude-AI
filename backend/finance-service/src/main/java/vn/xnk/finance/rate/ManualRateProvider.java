package vn.xnk.finance.rate;

import org.springframework.stereotype.Component;

/** Nguồn nhập tay (R13): tỷ giá do người dùng nhập qua API, không có lịch tự động. */
@Component
public class ManualRateProvider implements ExchangeRateProvider {

    public static final String SOURCE = "MANUAL";

    @Override
    public String source() {
        return SOURCE;
    }
}
