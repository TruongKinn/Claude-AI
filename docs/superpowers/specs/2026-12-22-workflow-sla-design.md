# Thiết kế: Quy trình liên thị trường cấu hình động và SLA

Ngày: 22/12/2026. Trạng thái: **đã chốt hướng, đang lập kế hoạch**. Chưa viết code.

## 1. Mục đích

Một đơn hàng đi trọn vòng qua nhiều thị trường (đầu tiên: Việt Nam và Hàn Quốc). Người dùng nhìn sơ đồ là biết đang tới bước nào, ai làm tiếp và còn bao lâu. Thêm hoặc bớt bước không cần release.

## 2. Phạm vi

**Làm trong đợt đầu**

- Engine quy trình nhỏ, đọc định nghĩa JSON lưu trong PostgreSQL
- Màn hình tải lên, kiểm tra, phát hành phiên bản quy trình
- Sơ đồ timeline bằng Angular, có panel chi tiết từng bước
- SLA theo giờ làm việc và ngày lễ từng nước, cảnh báo và báo cáo trễ
- Một quy trình mẫu VN → KR

**Không làm**

- Kéo thả vẽ quy trình, nhánh rẽ theo điều kiện, quy trình con
- Tiền gốc KRW, thuế Hàn, giao diện tiếng Hàn, tích hợp hải quan Hàn
- Thay các state machine hiện có của hợp đồng, đơn, chứng từ, lô hàng

**Phải tránh:** làm thay đổi hành vi flow Việt Nam đang chạy; có hai nơi cùng quyết định trạng thái nghiệp vụ.

## 3. Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| Nhúng Flowable | Có sẵn nhánh song song, phiên bản, giao việc | BPMN nặng, thêm bớt nút phức tạp hơn |
| **Engine riêng + JSON (đã chọn)** | Gọn, sửa nút dễ, học được cơ chế | Tự xử lý song song, từ chối, phiên bản |
| Khai báo trong file đi kèm bản build | Đơn giản nhất | Mỗi lần sửa phải release |

## 4. Nguyên tắc

- Engine **theo dõi và điều phối công việc**, không sở hữu trạng thái nghiệp vụ. State machine hiện có vẫn là nguồn chuẩn.
- Nút loại `EVENT` tự hoàn thành khi nhận sự kiện Kafka (ví dụ `order.approved`).
- Nút loại `MANUAL` do người có đúng quyền và chi nhánh bấm hoàn thành.

## 5. Định nghĩa quy trình

```json
{
  "key": "export-vn-kr",
  "trigger": { "direction": "EXPORT", "partnerCountry": "KR" },
  "branches": { "KR": "BUSAN" },
  "nodes": [
    { "id": "order_ok", "name": "Duyệt đơn", "market": "VN", "type": "EVENT",
      "event": "order.approved", "permission": "order:approve",
      "sla": { "hours": 4, "calendar": "BUSINESS", "warnBeforeHours": 1 } },
    { "id": "document", "name": "Chứng từ", "market": "VN", "type": "MANUAL",
      "permission": "document:create", "after": ["order_ok"], "onReject": "order_ok",
      "sla": { "hours": 8, "calendar": "BUSINESS", "warnBeforeHours": 2 } },
    { "id": "quote", "name": "Báo giá", "market": "KR", "type": "MANUAL",
      "permission": "order:update", "after": ["order_ok"],
      "sla": { "hours": 8, "calendar": "BUSINESS", "warnBeforeHours": 2 } },
    { "id": "send", "name": "Gửi hàng", "market": "VN", "type": "MANUAL",
      "permission": "shipment:manage", "after": ["document", "quote"],
      "sla": { "hours": 24, "calendar": "CALENDAR", "warnBeforeHours": 4 } }
  ]
}
```

Số giờ trên chỉ là ví dụ.

**Quy tắc**

- Cùng `after` thì chạy song song. Nhiều `after` thì chờ tất cả.
- Số phiên bản do hệ thống cấp. Bản đã phát hành không sửa được.
- Lượt chạy giữ phiên bản lúc bắt đầu.
- `onReject` phải trỏ tới một nút phía trước. Khi từ chối, nút đích và mọi nút phía sau nó được làm lại, lịch sử cũ vẫn giữ.
- Chặn phát hành nếu: trùng `id`, `after` trỏ vào nút không tồn tại, có vòng lặp, quyền không tồn tại, `EVENT` dùng sự kiện không nằm trong danh sách hỗ trợ.

## 6. Kiến trúc

Đặt trong `platform-service` (đã tiêu thụ sự kiện và gửi thông báo), package `workflow`.

| Bảng (schema `platform`) | Nội dung |
|---|---|
| `workflow_definition` | key, version, trạng thái DRAFT/PUBLISHED, JSON |
| `workflow_instance` | phiên bản, đơn hàng, chi nhánh theo từng nước |
| `workflow_node` | trạng thái, ready_at, due_at, done_at, thời gian tạm dừng |
| `workflow_history` | ai làm gì, lúc nào, lý do |
| `business_calendar`, `holiday` | giờ làm việc và ngày lễ theo nước |

`master-service` thêm cột `branch.country_code`, mặc định `VN`.

Lượt chạy tự tạo khi nhận `order.created` khớp `trigger` (quốc gia đối tác lấy qua API nội bộ của master), lấy bản quy trình mới nhất đã phát hành, nên các sự kiện nộp và duyệt đơn đến sau đều được ghi nhận. Đơn tạo trước khi bật tính năng không có lượt chạy.

Trạng thái nút: `WAITING → READY → DONE`, thêm `PAUSED`, `REJECTED`, `CANCELLED`.

**An toàn khi chạy**

- Sự kiện trùng được bỏ qua bằng `processed_event`.
- Hai nhánh xong cùng lúc: khóa dòng `workflow_instance` trước khi tính nút tiếp theo.
- Sự kiện đến trước khi nút `READY` được lưu lại và áp dụng khi nút sẵn sàng.
- Đơn bị hủy (`order.cancelled`) thì lượt chạy bị hủy.

## 7. SLA

- Đồng hồ chạy từ lúc nút `READY`.
- `BUSINESS`: tính theo giờ làm việc, ngày lễ, múi giờ của chi nhánh phụ trách. `CALENDAR`: tính liên tục.
- Tạm dừng phải nhập lý do. Hạn được cộng thêm đúng khoảng đã dừng.
- Job chạy mỗi phút (khóa ShedLock): sắp trễ thì báo người phụ trách; quá hạn thì báo người phụ trách và `GIAM_DOC_XNK` của chi nhánh. Mỗi loại báo một lần.
- **Không chặn** bước tiếp theo khi trễ.

## 8. API (bản nháp, chỉ thêm mới)

| Method | Đường dẫn `/api/platform/v1` | Quyền |
|---|---|---|
| POST | `/workflows/definitions` (lưu nháp, trả lỗi kiểm tra) | `workflow:publish` |
| POST | `/workflows/definitions/{id}/publish` | `workflow:publish` |
| GET | `/workflows/instances/{id}` | `workflow:read` |
| POST | `/workflows/instances/{id}/nodes/{nodeId}/{complete,reject,pause,resume}` | `workflow:act`, đúng quyền và chi nhánh |

## 9. Giao diện

Timeline SVG: xong (tím), đang làm (viền đậm), sắp trễ (vàng), quá hạn (đỏ), chưa tới (xám). Mỗi nút ghi mã nước. Panel chi tiết: người phụ trách, người làm tiếp theo, bắt đầu, hạn, đã dùng, còn lại. Màu luôn kèm chữ.

## 10. Tiêu chí nghiệm thu

1. Thêm một nút vào JSON rồi phát hành: đơn mới có nút đó, đơn đang chạy không đổi, không cần release.
2. Nút gộp chỉ `READY` khi mọi nút trước đã `DONE`.
3. JSON có vòng lặp bị từ chối, chỉ rõ nút lỗi.
4. SLA 8 giờ làm việc, bắt đầu 16:00 thứ Sáu (lịch 08:00 đến 17:00, nghỉ trưa bỏ qua trong ví dụ): hạn là 15:00 thứ Hai.
5. Người thiếu quyền hoặc sai chi nhánh bấm hoàn thành nhận 403.
6. Test flow Việt Nam hiện có vẫn pass.

## 11. Rủi ro và rollback

- Migration chỉ thêm bảng và cột. Có cờ bật/tắt tính năng; tắt đi thì flow cũ chạy như trước.
- Rủi ro chính: lỗi ở song song và từ chối quay lại. Cần integration test với Testcontainers cho hai phần này.

## 12. Quy trình mẫu VN → KR (người dùng giao cho người viết quyết định)

| # | id | Bước | Nước | Quyền cần có | Sau bước | Loại | SLA |
|---|---|---|---|---|---|---|---|
| 1 | order_ok | Duyệt đơn | VN | order:approve | (bắt đầu) | EVENT `order.approved` | 4 giờ làm việc |
| 2 | kr_confirm | Xác nhận đơn | KR | order:update | 1 | MANUAL | 8 giờ làm việc |
| 3 | booking | Đặt chỗ vận chuyển | VN | shipment:manage | 2 | EVENT lô hàng `BOOKED` | 16 giờ làm việc |
| 4 | documents | Lập bộ chứng từ | VN | document:create | 2 | MANUAL | 16 giờ làm việc |
| 5 | kr_review | Kiểm tra chứng từ | KR | document:approve | 4 | MANUAL, `onReject: documents` | 8 giờ làm việc |
| 6 | vn_customs | Thông quan xuất | VN | document:submit | 3, 5 | MANUAL | 16 giờ làm việc |
| 7 | departed | Hàng rời cảng | VN | shipment:manage | 6 | EVENT lô hàng `IN_TRANSIT` | 48 giờ lịch |
| 8 | arrived | Hàng đến Hàn | KR | shipment:manage | 7 | EVENT lô hàng `ARRIVED` | 168 giờ lịch |
| 9 | kr_customs | Thông quan nhập | KR | document:submit | 8 | MANUAL | 16 giờ làm việc |
| 10 | kr_received | Nhận hàng vào kho | KR | stock:move | 9 | MANUAL | 8 giờ làm việc |
| 11 | payment | Xác nhận thanh toán đủ | VN | payment:record | 10 | MANUAL | 40 giờ làm việc |
| 12 | close | Đối soát và đóng | VN | payment:record | 11 | MANUAL | 16 giờ làm việc |

Số giờ là giá trị khởi đầu, sửa trên bản JSON. Phía Hàn **có** người dùng: tài khoản ở realm nội bộ, phạm vi là chi nhánh có `country_code = KR`. Quyền dùng chung (hệ thống phân quyền hiện chỉ trả quyền, không trả tên vai trò), trường `market` quyết định chi nhánh nào xử lý.

Nút `EVENT` cho lô hàng dùng `shipment.status_changed` kèm điều kiện trạng thái (`"when": {"status": "BOOKED"}`). Người có quyền `workflow:publish` là `QUAN_TRI`.

## 13. Để người làm tự quyết

Cấu trúc class, chỉ mục database, bố cục tự động của sơ đồ SVG.
