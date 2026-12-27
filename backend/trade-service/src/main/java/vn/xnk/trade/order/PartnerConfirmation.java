package vn.xnk.trade.order;

/** Trạng thái phản hồi của đối tác trên đơn; CONFIRMED là trạng thái cuối. */
public enum PartnerConfirmation {
    PENDING,
    CONFIRMED,
    CHANGE_REQUESTED
}
