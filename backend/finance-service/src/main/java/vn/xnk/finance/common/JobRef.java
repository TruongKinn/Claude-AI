package vn.xnk.finance.common;

import java.util.UUID;

/** Tham chiếu tới một lần chạy (common.yaml JobRef). Các job tài chính chạy đồng bộ trong yêu cầu và trả trạng thái cuối. */
public record JobRef(UUID id, String status) {
}
