package vn.xnk.trade.lc;

/** Loại hạn của L/C: giao hàng chậm nhất, xuất trình chứng từ, hết hiệu lực. */
public enum LcDeadlineType {
    LATEST_SHIPMENT,
    PRESENTATION,
    EXPIRY
}
