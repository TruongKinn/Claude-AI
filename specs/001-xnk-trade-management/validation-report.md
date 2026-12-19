# Báo cáo kiểm chứng (quickstart.md mục 4)

Ngày: 2026-12-19. Môi trường: Docker cục bộ, 5 backend, fe-noibo/fe-doitac ở `ng serve`.
Người kiểm chứng: tự động qua API (curl) bằng tài khoản kiểm thử tạm có cùng vai trò và phạm vi với mẫu quickstart.
Chưa chạy: giao diện trình duyệt đầy đủ, bộ Playwright `frontend/e2e/`, ma trận `AuthorizationMatrix*` của mục 4 US1 bước 4.

## Kết quả đã kiểm

### US1 – Phạm vi và quyền
| Bước | Kết quả | Ghi chú |
|---|---|---|
| 1. Danh sách đơn của người bán (phạm vi đối tác A, HN, USD/EUR) | Đạt | 5 đơn, đều USD, đối tác A, HN |
| 2a. Hợp đồng cho đối tác B | Đạt | `SCOPE_PARTNER_DENIED` (422) |
| 2b. Hợp đồng JPY | Đạt | `SCOPE_CURRENCY_DENIED` (422) |
| 3. Người bán gọi duyệt đơn | Đạt | 403 `Thiếu quyền order:approve` |

### US2 – Hợp đồng và đơn hàng
| Bước | Kết quả | Ghi chú |
|---|---|---|
| 1. Hợp đồng USD 150.000 nộp | Đạt | `PENDING_APPROVAL`, `requiresDirectorApproval: true` |
| 2. Người bán duyệt hợp đồng | Đạt | 403 |
| 2. Giám đốc duyệt | Đạt | 200 |
| 3. Đơn từ hợp đồng, nộp, duyệt | Đạt | Đơn `DH-2026-000007`, `order.approved` trong outbox |
| 4. Gửi lại cùng `Idempotency-Key` | Đạt | 201 với `Idempotency-Replayed: true`, không tạo đơn thứ hai (chưa đếm lại số dòng trong DB) |

## Lỗi hạ tầng đã sửa trong lúc kiểm chứng
- **Kafka không có topic nào.** Các service phát sự kiện nhưng topic không tồn tại, outbox của `master` tồn đọng 17 sự kiện. Đã tạo các topic `xnk.master.v1`, `xnk.trade.v1`, `xnk.logistics.v1`, `xnk.finance.v1`, `xnk.audit.v1` (partition 3, replication 1). Sau đó outbox về 0 và `trade.ref_product` có dữ liệu. Cần đưa việc tạo topic vào script khởi động để không lặp lại.
- **Mã sản phẩm trong dữ liệu mẫu không đồng bộ.** `trade.order_line` tham chiếu một mã sản phẩm không tồn tại ở `master`. Đơn tạo mới phải dùng sản phẩm SK1 (đã đồng bộ).

## Chưa kiểm chứng
- US3 đến US7 và bước 4 của US1: chưa chạy.
- Tài khoản kiểm thử `tmp.us1` (phạm vi giống `kd.hn`) và `tmp.qa` đã tạo trong CSDL và Keycloak, cần xóa khi kết thúc kiểm chứng.
