# Quy ước API chung

**Plan**: [../plan.md](../plan.md) | Quyết định gốc: [research.md](../research.md) R17, R23, R28

Áp dụng cho mọi REST API trong [openapi/](./openapi). Các tệp OpenAPI tham chiếu lại phần chung ở [openapi/common.yaml](./openapi/common.yaml).

## 1. Đường dẫn và phiên bản

- Mẫu: `/api/<service>/v1/<tài-nguyên>`; tài nguyên là danh từ số nhiều, chữ thường, gạch nối (`/order-imports`).
- Hành động không phải CRUD là động từ con: `POST /contracts/{id}/approve`.
- Điểm nội bộ giữa service nằm dưới `/internal/...`, không qua Nginx, xác thực bằng token dịch vụ (client credentials).

## 2. Xác thực

- Mọi endpoint (trừ `/actuator/health/**`) cần `Authorization: Bearer <JWT>`.
- JWT do Keycloak cấp. Backend chấp nhận hai issuer: realm `xnk-internal` và `xnk-partner`. Token từ realm khác bị từ chối 401.
- `sub` là khóa tìm người dùng; backend tự lấy role, permission, phạm vi từ `master-service` (R7), không tin claim vai trò trong token cho quyết định nghiệp vụ.
- Thiếu hoặc sai token: `401`. Có token nhưng thiếu quyền hoặc ngoài phạm vi: `403`. Truy cập tài nguyên **ngoài phạm vi của đối tác** trả `404` để không lộ sự tồn tại (US6).

## 3. Lỗi (RFC 9457)

Mọi lỗi trả `Content-Type: application/problem+json`:

```json
{
  "type": "https://xnk.example/problems/validation-error",
  "title": "Dữ liệu không hợp lệ",
  "status": 422,
  "detail": "Đồng tiền JPY không nằm trong phạm vi của người dùng",
  "instance": "/api/trade/v1/orders",
  "code": "SCOPE_CURRENCY_DENIED",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "errors": [{ "field": "currency", "message": "Không được phép", "code": "SCOPE_CURRENCY_DENIED" }]
}
```

- `code` là mã máy ổn định, dùng cho test và giao diện; `title` và `detail` theo `Accept-Language`.
- `traceId` khớp với trace và log để hỗ trợ điều tra.

| Mã HTTP | Dùng khi |
|---------|----------|
| 400 | Yêu cầu sai cú pháp |
| 401 | Chưa đăng nhập hoặc token không hợp lệ |
| 403 | Thiếu permission hoặc vi phạm quy tắc (ví dụ tự duyệt chứng từ, `code = SELF_APPROVAL_FORBIDDEN`) |
| 404 | Không tồn tại, hoặc đối tác truy cập ngoài phạm vi |
| 409 | Xung đột trạng thái hoặc phiên bản (`code = INVALID_STATE_TRANSITION`, `VERSION_CONFLICT`) |
| 413 | Tệp quá lớn |
| 415 | Loại tệp không được phép |
| 422 | Dữ liệu hợp lệ cú pháp nhưng vi phạm quy tắc nghiệp vụ hoặc phạm vi |
| 429 | Vượt giới hạn tần suất |
| 503 | Phụ thuộc không khả dụng (circuit breaker mở) |

## 4. Phân trang, sắp xếp, lọc

- Danh sách lớn dùng **cursor**: `?limit=50&cursor=<opaque>`; phản hồi `{ "items": [...], "nextCursor": "..." | null }`. `limit` tối đa 200, mặc định 50.
- Danh sách nhỏ (danh mục, vai trò, chi nhánh) dùng **offset**: `?page=0&size=50`; phản hồi `{ "items": [...], "page": 0, "size": 50, "totalItems": 123 }`.
- Sắp xếp: `?sort=field,asc|desc` (nhiều trường cách nhau bằng dấu chấm phẩy). Chỉ các trường được tài liệu hóa mới sắp xếp được.
- Lọc: tham số phẳng theo tên trường (`?status=APPROVED&partnerId=...`); khoảng ngày dùng hậu tố `From` và `To` (`orderDateFrom`).
- Mọi kết quả danh sách đã bị giới hạn theo phạm vi người dùng trước khi phân trang.

## 5. Idempotency

- Các `POST` tạo mới hoặc nộp (tạo hợp đồng, tạo đơn, nộp chứng từ, ghi nhận thanh toán, tạo lô hàng) **bắt buộc** header `Idempotency-Key` (UUID do client sinh, ổn định giữa các lần thử lại).
- Cùng khóa, cùng nội dung: trả lại phản hồi đã lưu (kể cả mã trạng thái), kèm `Idempotency-Replayed: true`. Cùng khóa, khác nội dung: `422` với `code = IDEMPOTENCY_KEY_REUSED`. Khóa giữ 24 giờ.

## 6. Khóa lạc quan

- Tài nguyên có `version` trả kèm `ETag: "<version>"`. `PATCH` và các hành động đổi trạng thái gửi `If-Match: "<version>"`. Sai phiên bản: `409 VERSION_CONFLICT`. Thiếu `If-Match` trên `PATCH`: `428`.

## 7. Giới hạn tần suất

- Mọi phản hồi mang `X-RateLimit-Limit` và `X-RateLimit-Remaining`. Khi vượt ngưỡng: `429` kèm `Retry-After` (giây) và `X-RateLimit-Remaining: 0`.
- Nhóm giới hạn (cấu hình được, giá trị khởi điểm ở [research.md](../research.md) R23): đăng nhập (do Keycloak và Nginx), API nghiệp vụ theo người dùng, API đối tác theo hạn mức riêng, tác vụ nặng (nhập tệp, xuất báo cáo) theo số job đồng thời.

## 8. Định dạng dữ liệu

| Loại | Quy ước |
|------|---------|
| Thời điểm | ISO 8601 UTC, có `Z`: `2026-12-17T08:30:00Z` |
| Ngày nghiệp vụ | `YYYY-MM-DD`, theo múi giờ `Asia/Ho_Chi_Minh` |
| Tiền | Chuỗi thập phân, không dùng số thực: `"1250.5000"`; luôn kèm `currency` |
| Tỷ giá | Chuỗi thập phân tối đa 8 chữ số thập phân |
| Đồng tiền | ISO 4217, chữ hoa: `USD` |
| Định danh | UUID dạng chuỗi |
| Trạng thái | Chuỗi hằng chữ hoa, ví dụ `PENDING_APPROVAL` |
| Ngôn ngữ | Header `Accept-Language: vi` hoặc `en`; mặc định `vi`, cổng đối tác mặc định `en` |

## 9. Tệp

- Tải lên: `multipart/form-data`, tối đa 20 MB, loại PDF, XLSX, ảnh (kiểm tra theo nội dung). Sai: `413` hoặc `415`.
- Tải xuống: endpoint trả `{ "url": "...", "expiresAt": "..." }` là URL ký trước hiệu lực 60 giây. Mỗi lần cấp URL được ghi nhật ký truy cập.

## 10. Tác vụ bất đồng bộ

- Nhập hàng loạt và xuất báo cáo trả `202 Accepted` kèm `Location` của tài nguyên job; client hỏi trạng thái qua `GET` hoặc nhận thông báo thời gian thực.
- Trạng thái job: `QUEUED`, `RUNNING`, `DONE`, `FAILED`.

## 11. Che dữ liệu nhạy cảm

- Phản hồi cho người không có quyền xem dữ liệu nhạy cảm (số tài khoản, mã số thuế) trả giá trị đã che (`"****1234"`). Log và nhật ký kiểm toán luôn che các trường này (FR-032).
