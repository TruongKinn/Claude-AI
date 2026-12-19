# Kiến trúc hệ thống XNK

Tài liệu này mô tả các service backend, realm đăng nhập, sự kiện Kafka và luồng dữ liệu chính. Nguồn quyết định: [plan.md](../specs/001-xnk-trade-management/plan.md), [research.md](../specs/001-xnk-trade-management/research.md) (R6 đến R24), [contracts/events.md](../specs/001-xnk-trade-management/contracts/events.md). Khi có mâu thuẫn, các tài liệu trong `specs/` là nguồn chuẩn.

## Tổng quan

```
                 Trình duyệt (nhân viên)            Trình duyệt (đối tác)
                 noibo.localhost                    doitac.localhost
                         |                                  |
                         +----------- Nginx (TLS, rate limit, định tuyến) -----------+
                                       |                  |                  |
                              /api/<service>/...   /ws (STOMP)          /vi, /en (SPA)
                                       |
   +------------+------------+-----------+-----------+-----------+
   | master     | trade      | logistics | finance   | platform  |
   | :8081      | :8082      | :8083     | :8084     | :8085     |
   +------------+------------+-----------+-----------+-----------+
        |            |            |            |            |
        +------------+-----+------+------------+------------+
                           |
   PostgreSQL (schema theo service) | Redis (cache, pub/sub, rate limit, khóa)
   Kafka (KRaft) | OpenSearch (tìm kiếm) | MinIO (tệp) | ClamAV (quét) | SMTP
   Keycloak (realm xnk-internal, xnk-partner)
```

Mỗi service là một ứng dụng Spring Boot 4.1 trên JDK 21, build bằng Maven (`backend/`). Module `xnk-common` chứa phần dùng chung: bảo mật, phân quyền, outbox, lỗi Kafka, job nền, giới hạn tần suất.

## Các service

| Service | Cổng mặc định | Schema PostgreSQL | Trách nhiệm chính |
|---------|---------------|-------------------|-------------------|
| `master-service` | 8081 | `master` | Danh mục đối tác, chi nhánh, sản phẩm, biểu thuế, người dùng, role, phạm vi (nguồn duy nhất của phân quyền, R7) |
| `trade-service` | 8082 | `trade` | Hợp đồng, đơn hàng, nhập đơn từ XLSX (job nền có điểm dừng) |
| `logistics-service` | 8083 | `logistics` | Chứng từ, lô hàng, quy trình duyệt chứng từ, quét mã độc tệp (ClamAV) |
| `finance-service` | 8084 | `finance` | Khoản phải thu/phải trả, thuế ước tính, tỷ giá, đánh giá lại công nợ ngoại tệ |
| `platform-service` | 8085 | `platform` | Tìm kiếm (OpenSearch), thông báo và WebSocket, nhật ký kiểm toán `audit_log`, job dựng lại chỉ mục |

Mỗi service dùng một role PostgreSQL riêng (`xnk_master`, `xnk_trade`, ...). Quyền truy cập schema khác bị từ chối ở tầng cơ sở dữ liệu. Các bản sao tham chiếu (ví dụ `ref_*` của đối tác, chi nhánh, sản phẩm) được cập nhật qua sự kiện, không đọc chéo schema.

## Realm đăng nhập (Keycloak)

| Realm | Đối tượng | Ghi chú |
|-------|-----------|---------|
| `xnk-internal` | Nhân viên trong tổ chức | Chính sách mật khẩu và phiên riêng |
| `xnk-partner` | Đối tác bên ngoài | Tách realm để không lộ danh bạ nhân viên, giao diện đăng nhập riêng (FR-024) |

- Backend là resource server nhiều issuer: chọn cấu hình theo `iss` của JWT.
- JWT chỉ mang `sub` và tên realm role. Quyền, role và phạm vi không nằm trong token.
- Mỗi service gọi `GET /internal/users/{sub}/access-context` ở master-service, lưu đệm trong Redis với TTL 3 phút. Khi nhận `user.scope_changed`, service xóa đệm của người dùng đó.
- Nếu master-service không phản hồi, service dùng bản đệm cũ tối đa 10 phút, sau đó **từ chối** yêu cầu (fail closed).
- Endpoint `/internal/...` bị Nginx chặn từ bên ngoài.

## Luồng dữ liệu chính

1. **Ghi nghiệp vụ.** Một yêu cầu ghi (ví dụ duyệt đơn) cập nhật bảng nghiệp vụ và ghi `outbox_event` trong **cùng một transaction**.
2. **Relay outbox.** `OutboxScheduler` (xnk-common) đọc `outbox_event` bằng `FOR UPDATE SKIP LOCKED`, gửi lên Kafka với khóa phân vùng là `aggregateId`, rồi đánh dấu đã gửi. Độ trễ thường vài trăm mili giây (R10).
3. **Tiêu thụ sự kiện.** Consumer ghi `processed_event(consumer, eventId)` trong cùng transaction với tác động của nó, nên xử lý trùng không gây sai số liệu. Bảo đảm là ít nhất một lần.
4. **Lỗi.** Consumer thử lại 1 giây, 5 giây, 30 giây, 2 phút. Hết lần thử, bản ghi chuyển sang `<topic>.<group>.dlt`. Xem [runbook](runbook.md) để xử lý.

Ví dụ: `order.approved` được trade-service phát; logistics-service, finance-service và platform-service cập nhật bản sao, công nợ và chỉ mục tìm kiếm; platform-service gửi thông báo.

## Sự kiện Kafka

Phong bì chung gồm `eventId`, `eventType`, `schemaVersion`, `occurredAt`, `aggregateType`, `aggregateId`, `traceId`, `actor`, `payload`. Schema JSON nằm trong `backend/xnk-common/src/main/resources/events/`. Chi tiết xem [contracts/events.md](../specs/001-xnk-trade-management/contracts/events.md).

| Topic | Nhà phát | Số phân vùng khởi điểm | Ghi chú |
|-------|----------|------------------------|---------|
| `xnk.master.v1` | master | 6 | Đối tác, chi nhánh, sản phẩm, biểu thuế, người dùng |
| `xnk.trade.v1` | trade | 6 | Hợp đồng, đơn hàng |
| `xnk.logistics.v1` | logistics | 6 | Chứng từ, lô hàng |
| `xnk.finance.v1` | finance | 6 | Thanh toán, tỷ giá |
| `xnk.audit.v1` | cả 5 service | 12 | `audit.entry`, platform-service tiêu thụ và ghi `audit_log` |
| `<topic>.<group>.dlt` | consumer | theo topic gốc | Sự kiện lỗi sau khi hết số lần thử lại |

Giữ sự kiện 7 ngày trên Kafka. Nhật ký kiểm toán lâu dài nằm trong `audit_log`. Thứ tự chỉ được đảm bảo trong cùng một `aggregateId`.

Consumer group chính: `platform.notification`, `platform.search`, `platform.audit`, `finance.orders`, `finance.shipments`, `finance.refs`, `logistics.orders`, `trade.refs`, `trade.shipments`. Mọi service đều tiêu thụ `user.scope_changed` để xóa đệm phân quyền.

## Tìm kiếm

- Chỉ mục OpenSearch cho đơn hàng, chứng từ và đối tác (R16).
- Mỗi tài liệu mang `branchId`, `partnerId`, `currency`. Mọi truy vấn tự thêm bộ lọc theo `AccessContext` trong một lớp truy vấn duy nhất (FR-026).
- Chỉ mục được cập nhật bởi consumer `platform.search`. Có thể dựng lại toàn bộ bằng job `reindex-opensearch`, job này đọc từ bảng `platform.search_document` (xem [runbook](runbook.md)).

## Tệp, quét mã độc và tải xuống

- Tệp lưu ở MinIO. Cơ sở dữ liệu chỉ giữ `object_key`, `sha256` và kích thước (R18).
- Tệp tải lên vào khu vực tạm với `scan_status = PENDING`. ClamAV quét, chỉ chuyển sang `CLEAN` mới được nộp chứng từ (R19, FR-014). Giới hạn 20 MB, kiểm tra magic bytes.
- Tải xuống qua URL ký trước có hiệu lực 60 giây, chỉ cấp sau khi kiểm tra quyền và phạm vi. Mỗi lần cấp ghi một `audit.entry` loại `ACCESS`.

## Xử lý nền

- **Spring Batch** cho job có điểm dừng: nhập đơn, dựng lại chỉ mục, đánh giá lại công nợ. Job đang dở (`QUEUED`, `RUNNING`) được chạy tiếp khi service khởi động lại.
- **ShedLock** (khóa trong PostgreSQL) cho job theo lịch, để chỉ một instance chạy tại một thời điểm (R21):
  - đồng bộ tỷ giá: 09:00 hằng ngày (`Asia/Ho_Chi_Minh`);
  - đánh giá lại công nợ ngoại tệ: 01:00 hằng ngày;
  - quét tệp chờ (logistics): mỗi 5 giây, khóa tối đa 5 phút.

## Thời gian thực, giới hạn tần suất, quan sát

- **Thông báo:** WebSocket (STOMP) từ platform-service, xác thực JWT khi kết nối. Khi có nhiều instance, Redis pub/sub chuyển tin tới đúng phiên. Email gửi qua SMTP theo `notification_preference` (FR-027).
- **Giới hạn tần suất:** Nginx `limit_req` theo IP (20 yêu cầu mỗi giây). Bucket4j với bộ đếm Redis theo người dùng hoặc API key đối tác, cấu hình trong `rate-limits.yml`. Vượt ngưỡng trả HTTP 429 kèm `Retry-After`.
- **Quan sát (kế hoạch, R24):** Micrometer và Actuator cho Prometheus, OpenTelemetry cho trace, log JSON có `traceId` đẩy vào Loki, dashboard Grafana. Các thành phần này chưa có trong `deploy/docker-compose.yml`.

## Hạ tầng phát triển

Xem [deploy/README.md](../deploy/README.md). Hiện tại `docker-compose.yml` gồm PostgreSQL, Redis, Kafka (KRaft một nút), OpenSearch (chỉ phát triển, tắt bảo mật), MinIO, Keycloak (lưu dữ liệu trong PostgreSQL, chế độ start-dev chỉ dùng khi phát triển), ClamAV và MailHog. Nginx và các service Spring chưa có trong file compose.

## Tham chiếu

- [plan.md](../specs/001-xnk-trade-management/plan.md): cấu trúc thư mục và mục tiêu hiệu năng.
- [research.md](../specs/001-xnk-trade-management/research.md): các quyết định kỹ thuật (R1 đến R31).
- [contracts/events.md](../specs/001-xnk-trade-management/contracts/events.md): hợp đồng sự kiện.
- [contracts/permissions.md](../specs/001-xnk-trade-management/contracts/permissions.md): ma trận quyền.
