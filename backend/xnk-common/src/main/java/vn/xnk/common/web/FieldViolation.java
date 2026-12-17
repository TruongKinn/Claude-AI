package vn.xnk.common.web;

/** Lỗi theo trường trong phản hồi Problem Details (api-conventions mục 3). */
public record FieldViolation(String field, String message, String code) {
}
