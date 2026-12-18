package vn.xnk.logistics.shipment;

/** Trạng thái lô hàng (data-model.md mục 3, Máy trạng thái lô hàng). */
public enum ShipmentStatus {
    PLANNED,
    BOOKED,
    IN_TRANSIT,
    ARRIVED,
    CUSTOMS_CLEARANCE,
    DELIVERED,
    CLOSED,
    CANCELLED
}
