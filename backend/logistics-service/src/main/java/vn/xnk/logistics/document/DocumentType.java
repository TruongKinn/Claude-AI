package vn.xnk.logistics.document;

/** Loại chứng từ. {@code CUSTOMS_DECLARATION} nằm ngoài FR-011, thêm theo mục Assumptions của spec. */
public enum DocumentType {
    COMMERCIAL_INVOICE,
    PACKING_LIST,
    BILL_OF_LADING,
    AIR_WAYBILL,
    CERTIFICATE_OF_ORIGIN,
    CUSTOMS_DECLARATION
}
