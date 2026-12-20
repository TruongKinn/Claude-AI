---
paths:
  - "backend/**/*.java"
---

# Quy tắc Java / Spring (backend XNK)

- Constructor injection, field `private final`. Không dùng `@Autowired` trên field.
- Controller mỏng: validate, gọi service, trả response. Logic nghiệp vụ nằm ở service.
- Không trả `@Entity` ra API. Dùng `record` cho DTO.
- `@Transactional` ở service. Query chỉ đọc dùng `readOnly = true`.
- Không gọi trực tiếp repository hoặc entity của module khác. Đi qua service công khai của module đó hoặc `xnk-common`.
- Lỗi nghiệp vụ: ném exception kế thừa từ lớp lỗi chung, xử lý tập trung bằng `@RestControllerAdvice`, trả `ProblemDetail`.
- Không nuốt exception, không log mật khẩu, token, dữ liệu cá nhân.
- Danh sách phải phân trang. Không trả toàn bộ bảng.
- Tiền và số lượng dùng `BigDecimal`, không dùng `double`.
- Múi giờ: lưu `Instant`/`OffsetDateTime`, không dùng `LocalDateTime` cho thời điểm thực.
