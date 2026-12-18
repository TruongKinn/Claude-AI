package vn.xnk.trade.order;

/** Trạng thái đơn hàng (data-model.md mục 2, contracts/openapi/trade-service.yaml). */
public enum OrderStatus {
    DRAFT,
    SUBMITTED,
    APPROVED,
    REJECTED,
    IN_FULFILLMENT,
    COMPLETED,
    CANCELLED
}
