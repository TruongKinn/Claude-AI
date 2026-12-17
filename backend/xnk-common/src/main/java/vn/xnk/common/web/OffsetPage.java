package vn.xnk.common.web;

import java.util.List;

/** Trang kết quả theo offset cho danh mục nhỏ: {@code { "items", "page", "size", "totalItems" }}. */
public record OffsetPage<T>(List<T> items, int page, int size, long totalItems) {
}
