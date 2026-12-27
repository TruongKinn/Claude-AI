package vn.xnk.finance.ledger;

/** Mốc tính hạn thanh toán của một đợt: ngày đơn, ngày tàu chạy (vận đơn) hoặc ngày hàng tới. */
public enum DueTrigger {
    ORDER_DATE,
    BL_DATE,
    ARRIVAL_DATE
}
