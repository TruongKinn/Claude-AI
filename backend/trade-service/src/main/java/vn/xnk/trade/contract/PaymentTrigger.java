package vn.xnk.trade.contract;

/** Mốc bắt đầu tính hạn thanh toán: ngày đơn, ngày vận đơn (lô hàng khởi hành) hoặc ngày hàng đến. */
public enum PaymentTrigger {
    ORDER_DATE,
    BL_DATE,
    ARRIVAL_DATE
}
