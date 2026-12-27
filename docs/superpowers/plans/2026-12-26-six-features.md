# Sáu chức năng bổ sung: Implementation Plan

> **For agentic workers:** mỗi task do một subagent sở hữu trọn một nhóm tệp. Các task chạy song song trên cùng thư mục làm việc.

**Goal:** Thêm nhắc nợ, phí lưu container, giá vốn và lãi/lỗ, thao tác của đối tác, AI đối chiếu chứng từ, L/C.

**Architecture:** Hợp đồng chung (OpenAPI, JSON Schema sự kiện, ma trận quyền) chốt trước ở task 0. Sau đó mỗi service và mỗi nhóm màn hình làm độc lập theo hợp đồng đó.

**Tech Stack:** Spring Boot 4, Java 21, PostgreSQL/Flyway, Kafka, Angular 22, ng-zorro, Vitest.

**Spec:** [2026-12-26-six-features-design.md](../specs/2026-12-26-six-features-design.md)

## Global Constraints

- Không commit, push, đổi nhánh, stash hay reset. Chỉ sửa tệp trong phần sở hữu của task.
- Không sửa `specs/**/contracts/**`, `backend/xnk-common/**`, `frontend/projects/api-client/**`. Thấy hợp đồng sai thì dừng phần đó và báo lại.
- Migration mới có số lớn hơn 1000 và lớn hơn mọi V hiện có của service. Không sửa migration đã commit.
- Tiền: `BigDecimal`, chuỗi thập phân trong JSON, cột `varchar(256)` với `MoneyAmountConverter`; không cộng, so sánh, sắp xếp tiền trong SQL.
- Endpoint gắn `@RequiresPermission` và `@Operation(operationId)` đúng hợp đồng; truy vấn qua `ScopedRepository`; ngoài phạm vi trả 404; thao tác ghi có `@Audited`.
- Ngày nghiệp vụ theo `Asia/Ho_Chi_Minh`, lấy từ `Clock` để test được.
- Không thêm dependency. Không tắt, bỏ qua hay nới test để qua.
- Backend chạy `./mvnw -o -pl <service> ...` **không** kèm `-am` (xnk-common đã cài vào `~/.m2`; build song song có `-am` sẽ đụng thư mục `target`).

## Review Focus

1. Chia đợt thanh toán có số lẻ (33.33/33.33/33.34 của 100.0001): tổng các đợt đúng bằng giá trị đơn.
2. Sự kiện lô hàng đến finance hoặc trade trước hay lặp lại: không đặt sai hạn, không mất hạn.
3. Lưu lại danh sách container sau khi đã nhập ngày lấy và trả vỏ: không mất các ngày đó.
4. Đối tác A gọi endpoint ghi với id đơn hoặc chứng từ của đối tác B hay chứng từ nội bộ: 404 và không đổi dữ liệu.
5. Job nhắc chạy lại trong cùng ngày, hoặc lỡ một ngày: không nhắc trùng, không bỏ sót mốc.

---

### Task 0: Hợp đồng chung (đã làm trong phiên chính)

- [x] OpenAPI trade, finance, logistics, platform; `events.md`; 9 schema sự kiện mới; ma trận quyền; seed `V1002`
- [x] Sinh lại `projects/api-client`; cài `xnk-common`

### Task 1: trade-service — điều khoản thanh toán, xác nhận của đối tác, L/C

**Files:** `backend/trade-service/**`. Tạo `V1002__payment_terms_partner_lc.sql`, package `lc/`, `jobs/`.

**Produces:** `order.approved.payload.paymentTerms`; `order.partner_responded`; `lc.deadline_approaching`; job `lc-deadline-reminder`; API `/jobs`.

- [ ] Điều khoản: tổng 100, tối đa 10 dòng, sai thì 400 kèm `errors[].field = paymentTerms`; lưu, trả về, đưa vào **mọi** đường phát `order.approved` (duyệt tay và AI)
- [ ] `confirmOrderByPartner`: test được phép, `CHANGE_REQUESTED` thiếu note, đơn `DRAFT` 409, đã `CONFIRMED` 409, đơn của đối tác khác 404
- [ ] L/C: máy trạng thái (bảng chuyển hợp lệ và không hợp lệ), hạn xuất trình, phạm vi, `If-Match`, lịch sử chỉ thêm
- [ ] Điền `shippedDate` từ `shipment.status_changed` theo quy tắc F6; không ghi đè
- [ ] Job nhắc: test các mốc 7, 3, 1, 0, chạy lại cùng ngày, lỡ ngày
- [ ] Cập nhật conformance và authorization matrix; chạy toàn bộ `verify` của service

### Task 2: finance-service — đợt công nợ, nhắc nợ, tuổi nợ, chi phí, giá vốn, lãi/lỗ

**Files:** `backend/finance-service/**`. Tạo `V1001__installments_costs.sql`, package `cost/`, `reminder/`.

**Consumes:** `paymentTerms`, `atd`, `ata` (đều tùy chọn). **Produces:** `account_item.due_soon|due_today|overdue`; job `debt-due-reminder`.

- [ ] Chia đợt (Review Focus 1); thiếu điều khoản thì giữ hành vi cũ
- [ ] Điền hạn theo mốc `BL_DATE`, `ARRIVAL_DATE` (Review Focus 2)
- [ ] Đối soát phân bổ qua nhiều đợt; hủy đơn hủy mọi đợt đang mở
- [ ] Sửa hạn, tuổi nợ (biên 0, 1, 30, 31, 60, 61, 90, 91 ngày)
- [ ] Job nhắc nợ (Review Focus 5)
- [ ] Lưu dòng hàng của đơn; chi phí; phân bổ chi phí không lệch tổng; giá vốn; lãi/lỗ; trường hợp `complete=false`
- [ ] Conformance, authorization matrix, `verify`

### Task 3: logistics-service — phí lưu container, chứng từ của đối tác

**Files:** `backend/logistics-service/**`. Tạo `V1001__free_time_partner_documents.sql`, package `storage charge` đặt tên `demurrage/`.

**Produces:** `atd`, `ata` trong `shipment.status_changed`; `shipment.free_time_expiring|exceeded`; job `container-free-time-reminder`.

- [ ] Bộ tính phí thuần (không Spring) với test biên: ngày miễn phí cuối, ngày kế tiếp, 0 ngày miễn phí, đã dừng
- [ ] Mốc container; `setShipmentContainers` giữ mốc theo `containerNo` (Review Focus 3)
- [ ] API phí và danh sách rủi ro; job nhắc
- [ ] Chứng từ đối tác (Review Focus 4): nguồn `PARTNER`, chặn `CUSTOMS_DECLARATION`, nội bộ vẫn duyệt được
- [ ] Conformance, authorization matrix, `verify`

### Task 4: platform-service, master-service — thông báo, AI đối chiếu, tài liệu

**Files:** `backend/platform-service/**`, `backend/master-service/**`, `deploy/.env.example`, `README.md`, `docs/runbook.md`. Tạo `V1006__document_check.sql`, package `documentcheck/`.

- [ ] Quy tắc và mẫu vi/en cho 9 sự kiện mới. `document_missing` và `overdue_documents` gửi tới `recipientUserId` (quá hạn thêm người có `document:approve` trong chi nhánh); hiện các sự kiện này bị bỏ qua
- [ ] Bộ so sánh thuần Java, sai số tiền 0.01, chuẩn hóa số kiểu `1,234.50` và `1.234,50`; số mơ hồ thì `UNREADABLE`
- [ ] Trích dữ liệu bằng Claude và Gemini, không kèm công cụ; tắt mặc định; giới hạn 10 lần/phút/người; đối tác 403
- [ ] Kết quả lưu lại; khi đọc lại phải kiểm quyền xem chứng từ qua logistics
- [ ] Conformance, authorization matrix, `verify` của hai service

### Task 5: fe-noibo A — hợp đồng, L/C, tài chính

**Files:** `frontend/projects/fe-noibo/src/app/{trade/contracts,trade/lc,finance}/**`, `trade/*.ts`, `app.routes.ts`, `nav.ts`, `admin/jobs/**`.

- [ ] Nhập và xem điều khoản thanh toán; màn hình L/C; tuổi nợ; đợt và sửa hạn; chi phí, giá vốn, lãi/lỗ; job của trade trong màn job

### Task 6: fe-noibo B — lô hàng, chứng từ, chi tiết đơn

**Files:** `frontend/projects/fe-noibo/src/app/{logistics,platform,trade/orders,notifications}/**`.

- [ ] Phí lưu container và danh sách rủi ro; nút AI đối chiếu và kết quả; nguồn chứng từ; phản hồi của đối tác trên đơn

### Task 7: fe-doitac — xác nhận đơn, nộp chứng từ

**Files:** `frontend/projects/fe-doitac/**`.

- [ ] Xác nhận hoặc yêu cầu sửa; tạo, tải tệp, nộp chứng từ; dịch vi/en

### Task 8: Ghép và rà soát (phiên chính)

- [ ] Gộp chuỗi dịch của fe-noibo, `check-i18n`, build hai app, toàn bộ unit test, `verify` backend
- [ ] Rà soát toàn bộ diff bằng một reviewer độc lập, sửa lỗi nặng
