package vn.xnk.logistics.demurrage;

/** Trạng thái tính phí của một container với một loại phí. EXPIRING khi còn 0 đến 3 ngày miễn phí. */
public enum StorageState {
    NOT_STARTED,
    RUNNING,
    EXPIRING,
    EXCEEDED,
    STOPPED
}
