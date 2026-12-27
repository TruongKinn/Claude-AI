# Events: hợp đồng sự kiện Kafka và kênh thời gian thực

**Plan**: [../plan.md](../plan.md) | Quyết định: [research.md](../research.md) R10, R11, R22

## 1. Phong bì (envelope)

Mọi sự kiện có cùng phong bì, nội dung nghiệp vụ nằm trong `payload`.

```json
{
  "eventId": "0194c5e0-6f6a-7c3a-8a10-2f6f0e4d9b11",
  "eventType": "order.approved",
  "schemaVersion": 1,
  "occurredAt": "2026-12-17T08:30:00Z",
  "aggregateType": "Order",
  "aggregateId": "0194c5df-1b2c-7d4e-9f00-aa11bb22cc33",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "actor": { "userId": "0194...", "branchId": "0194...", "partnerId": null },
  "payload": { }
}
```

| Trường | Quy tắc |
|--------|---------|
| `eventId` | UUID duy nhất; consumer dùng để chống xử lý trùng (`processed_event`) |
| `eventType` | `<thực thể>.<hành động>`, chữ thường, gạch dưới trong hành động nhiều từ |
| `schemaVersion` | Số nguyên; đổi nghĩa hoặc bỏ trường thì tăng |
| `aggregateId` | Khóa phân vùng Kafka, giữ thứ tự theo đối tượng |
| `actor` | Người thực hiện; rỗng với job hệ thống (`userId = null`, `system = "<tên job>"`) |
| `payload` | Chỉ chứa dữ liệu cần thiết cho consumer; **không** chứa dữ liệu nhạy cảm (số tài khoản, mã số thuế) |

Phát qua Transactional Outbox: ghi `outbox_event` trong cùng transaction với nghiệp vụ, relay đẩy lên Kafka. Bảo đảm **ít nhất một lần**, nên consumer phải idempotent.

## 2. Topic

| Topic | Nhà phát | Khóa | Ghi chú |
|-------|----------|------|---------|
| `xnk.master.v1` | master-service | `aggregateId` | |
| `xnk.trade.v1` | trade-service | `aggregateId` | |
| `xnk.logistics.v1` | logistics-service | `aggregateId` | |
| `xnk.finance.v1` | finance-service | `aggregateId` | |
| `xnk.audit.v1` | cả 5 service | `entityId` | Sự kiện `audit.entry`; platform-service tiêu thụ |
| `<topic>.<group>.dlt` | consumer | giữ nguyên | Topic chứa sự kiện lỗi sau khi hết số lần thử lại |

Số phân vùng khởi điểm: 6 cho mỗi topic nghiệp vụ, 12 cho `xnk.audit.v1`. Giữ sự kiện 7 ngày (audit lâu dài nằm ở `audit_log`).

## 3. Danh mục sự kiện

| `eventType` | Topic | Phát khi | Payload chính |
|-------------|-------|----------|---------------|
| `user.scope_changed` | master | Đổi role, quyền hoặc phạm vi người dùng | `userId`, `keycloakSub` |
| `partner.changed` | master | Tạo, sửa, vô hiệu, ẩn dữ liệu đối tác | `partnerId`, `code`, `name`, `status` |
| `branch.changed` | master | Tạo, sửa chi nhánh | `branchId`, `code`, `name`, `timezone`, `status` |
| `product.changed` | master | Tạo, sửa sản phẩm | `productId`, `sku`, `name`, `hsCode`, `status` |
| `tax_rate.changed` | master | Thêm hoặc đổi biểu thuế | `taxRateId`, `hsCode`, `taxType`, `rate`, `effectiveFrom`, `effectiveTo` |
| `contract.approved` | trade | Hợp đồng được duyệt | `contractId`, `no`, `partnerId`, `branchId`, `currency`, `totalValue`, `direction` |
| `contract.submitted` | trade | Hợp đồng được nộp duyệt | `contractId`, `no`, `partnerId`, `branchId`, `currency`, `totalValue`, `requiredRole` |
| `order.submitted` | trade | Đơn được nộp duyệt | `orderId`, `no`, `partnerId`, `branchId`, `currency`, `totalAmount` |
| `order.created` | trade | Tạo đơn | `orderId`, `no`, `contractId`, `partnerId`, `branchId`, `currency`, `direction`, `totalAmount` |
| `order.approved` | trade | Đơn được duyệt | `orderId`, `no`, `partnerId`, `branchId`, `currency`, `direction`, `totalAmount`, `orderDate`, `lines[]` (`productId`, `hsCode`, `quantity`, `lineTotal`), tùy chọn `paymentTerms[]` (`percent`, `trigger`, `days`) |
| `order.cancelled` | trade | Hủy đơn | `orderId`, `reason` |
| `order.auto_approved` | trade | AI tự duyệt đơn (phát kèm `order.approved`) | `orderId`, `no`, `partnerId`, `branchId`, `currency`, `totalAmount` |
| `document.submitted` | logistics | Nộp chứng từ | `documentId`, `no`, `type`, `orderId`, `partnerId`, `branchId`, `submittedBy` |
| `document.approved` | logistics | Duyệt chứng từ | `documentId`, `type`, `orderId`, `partnerId`, `approvedBy` |
| `document.rejected` | logistics | Từ chối chứng từ | `documentId`, `type`, `orderId`, `rejectedBy`, `reason` |
| `shipment.status_changed` | logistics | Lô hàng đổi trạng thái | `shipmentId`, `no`, `orderId`, `partnerId`, `branchId`, `fromStatus`, `toStatus`, tùy chọn `atd`, `ata` |
| `payment.received` | finance | Ghi nhận thanh toán | `paymentId`, `partnerId`, `branchId`, `direction`, `currency`, `amount`, `paidAt` |
| `exchange_rate.updated` | finance | Có tỷ giá mới hoặc đổi tay | `currency`, `rateDate`, `rateToBase`, `source`, `isCarriedOver` |
| `job.failed` | finance, logistics | Job định kỳ thất bại liên tiếp đạt ngưỡng `xnk.jobs.failure-alert-threshold` (mỗi lần thất bại tiếp theo khi vẫn trên ngưỡng). Chỉ phát qua outbox, không phát cho từng lần chạy. `aggregateType = JobRun`, `aggregateId` là id lần chạy thất bại gần nhất | `jobName`, `service`, `consecutiveFailures`, `threshold`, `lastRunId`, `failedAt`, `errorMessage`; `actor` là `system = <tên job>` |
| `order.partner_responded` | trade | Đối tác xác nhận đơn hoặc yêu cầu sửa | `orderId`, `no`, `partnerId`, `branchId`, `decision`, `note` |
| `lc.deadline_approaching` | trade | Hạn L/C còn 7, 3, 1, 0 ngày, hoặc vừa quá hạn tối đa 7 ngày (nhắc bù một lần, `daysLeft` âm) | `lcId`, `lcNo`, `contractId`, `partnerId`, `branchId`, `deadlineType`, `deadline`, `daysLeft` |
| `account_item.due_soon`, `account_item.due_today`, `account_item.overdue` | finance | Job nhắc nợ mỗi sáng. `days`: số ngày còn lại, 0, hoặc số ngày đã quá | `accountItemId`, `orderId`, `orderNo`, `partnerId`, `branchId`, `kind`, `currency`, `outstandingAmount`, `dueDate`, `days` |
| `shipment.document_missing`, `shipment.overdue_documents` | logistics | Job nhắc chứng từ thiếu | `shipmentId`, `no`, `orderId`, `partnerId`, `branchId`, `recipientUserId`, `documentType`, `etaDate` |
| `shipment.free_time_expiring`, `shipment.free_time_exceeded` | logistics | Job nhắc phí lưu container. `days`: số ngày còn lại hoặc đã quá | `shipmentId`, `no`, `partnerId`, `branchId`, `containerNo`, `kind`, `lastFreeDate`, `days` |
| `audit.entry` | audit | Mọi thay đổi nghiệp vụ và lượt truy cập chứng từ | `kind` (`CHANGE`/`ACCESS`), `action`, `entityType`, `entityId`, `branchId`, `partnerId`, `before`, `after` (đã che dữ liệu nhạy cảm) |

## 4. Người tiêu thụ

| Consumer (group) | Tiêu thụ | Hành động |
|------------------|----------|-----------|
| `platform.notification` | `contract.submitted`, `order.submitted`, `document.submitted`, `contract.approved`, `order.approved`, `order.auto_approved`, `order.cancelled`, `document.*`, `shipment.status_changed`, `payment.received`, `exchange_rate.updated`, `order.partner_responded`, `lc.deadline_approaching`, `account_item.*`, `shipment.document_missing`, `shipment.overdue_documents`, `shipment.free_time_*` | Tạo `notification`, đẩy WebSocket, gửi email theo `notification_preference` (FR-027) |
| `platform.search` | `order.*`, `document.*`, `partner.changed` | Cập nhật chỉ mục OpenSearch (FR-026) |
| `platform.audit` | `xnk.audit.v1` | Ghi `audit_log` (FR-030, FR-031) |
| `finance.orders` | `order.approved`, `order.cancelled` | Tạo hoặc hủy `account_item`, tính thuế ước tính |
| `finance.shipments` | `shipment.status_changed` | Chốt thuế khi sang `CUSTOMS_CLEARANCE`; điền hạn công nợ khi sang `IN_TRANSIT` hoặc `ARRIVED` |
| `finance.refs` | `partner.changed`, `tax_rate.changed` | Cập nhật bản sao tham chiếu |
| `logistics.orders` | `order.approved`, `order.cancelled`, `partner.changed`, `branch.changed`, `product.changed` | Cập nhật `ref_*` |
| `trade.refs` | `partner.changed`, `branch.changed`, `product.changed` | Cập nhật `ref_*` |
| `trade.shipments` | `shipment.status_changed` | Chuyển đơn sang `IN_FULFILLMENT` và `COMPLETED`; điền ngày giao hàng của L/C khi sang `IN_TRANSIT` |
| mọi service | `user.scope_changed` | Xóa cache `AccessContext` của người dùng đó |

## 5. Xử lý lỗi và thứ tự

- Retry theo cấp số nhân (1s, 5s, 30s, 2 phút), tối đa 4 lần, sau đó chuyển sang `<topic>.<group>.dlt` và phát cảnh báo.
- Thứ tự chỉ đảm bảo **trong cùng `aggregateId`**. Consumer không được giả định thứ tự giữa các đối tượng khác nhau.
- Consumer idempotent: ghi `processed_event(consumer, eventId)` trong cùng transaction với tác động của nó.
- Sự kiện đến sớm hơn bản sao tham chiếu (ví dụ `order.approved` trước `partner.changed`): consumer tạo bản sao tối thiểu từ payload hoặc đưa vào hàng chờ thử lại, không bỏ qua.

## 6. Kiểm thử hợp đồng

- Mỗi `eventType` có một JSON Schema ở `backend/xnk-common/src/main/resources/events/<eventType>.v<schemaVersion>.json`.
- Test phía nhà phát kiểm tra payload khớp schema; test phía consumer chạy với sự kiện mẫu từ chính schema.
- Thay đổi schema không tương thích làm hỏng build.

## 7. Kênh thời gian thực (WebSocket)

Không phải Kafka; đây là hợp đồng giữa `platform-service` và Angular.

- Kết nối: `wss://<host>/api/platform/v1/ws`, gửi `Authorization: Bearer <JWT>` ở khung `CONNECT` (STOMP). Token sai hoặc hết hạn: đóng kết nối.
- Đăng ký: `/user/queue/notifications` (chỉ nhận thông báo của chính người dùng).
- Thông điệp:

```json
{
  "id": "0194...",
  "type": "document.rejected",
  "title": "Chứng từ bị từ chối",
  "body": "Hóa đơn thương mại CI-0042 bị từ chối: thiếu chữ ký",
  "link": "/documents/0194...",
  "createdAt": "2026-12-17T08:30:00Z"
}
```

- Khi mất kết nối, client tự nối lại và gọi `GET /api/platform/v1/notifications?unread=true` để bù thông báo bị lỡ.
- Thông báo cho đối tác chỉ gồm sự kiện thuộc phạm vi `PARTNER` của họ, và nội dung dùng ngôn ngữ của tài khoản.
