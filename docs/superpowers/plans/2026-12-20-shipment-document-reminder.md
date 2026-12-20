# Nhắc chứng từ thiếu cho lô hàng sắp đến hạn: Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi sáng hệ thống nhắc người lập chứng từ khi lô hàng còn 5 ngày tới ETA mà còn thiếu chứng từ bắt buộc, và nhắc người phụ trách khi đã quá ETA.

**Architecture:** Một job mới trong logistics-service rà các lô chưa kết thúc, dùng lại `ShipmentDocumentChecklist` và một lớp chính sách thuần (`ReminderPolicy`) để quyết định ai cần nhắc. Nhắc được phát qua outbox (`xnk.logistics.v1`) và platform-service tạo thông báo theo người nhận đã định sẵn. Bảng `shipment_reminder_log` chống nhắc trùng. ETA được sửa được khi lô đã đi, có lịch sử.

**Tech Stack:** Java 21, Spring Boot 4.1, JPA/Flyway, ShedLock (qua `BatchSupport`), Kafka outbox, Angular 22 + ng-zorro, Vitest, Testcontainers (IT).

**Spec:** [docs/superpowers/specs/2026-12-20-shipment-document-reminder-design.md](../specs/2026-12-20-shipment-document-reminder-design.md)

## Global Constraints

- Không sửa migration Flyway đã commit; schema mới đi trong `backend/logistics-service/src/main/resources/db/migration/V5__shipment_reminder.sql` (V1–V4 đã có).
- Không commit, không push khi chưa được yêu cầu. Mỗi task kết thúc bằng lệnh chạy test và kết quả, chưa commit.
- Phân quyền và phạm vi chi nhánh áp ở backend (FR-004, FR-017). Không chỉ ẩn nút ở frontend.
- Mẫu thông báo mới có đủ bản `vi` và `en` (FR-036).
- Chuỗi tiếng Việt trên giao diện đi qua `xnkT`/`i18n.t`; chạy `node scripts/check-i18n.mjs` trước khi báo xong.
- Nếu API đổi, cập nhật OpenAPI `specs/001-xnk-trade-management/contracts/openapi/logistics-service.yaml` và sinh lại client (`npm run generate:api-client`).

## Review Focus

1. **ETA trống** (lô chưa nhập ngày đến): không được nhắc "còn N ngày" hay "quá ETA". Hành vi mong đợi: bỏ qua lô, không báo lỗi. Thuộc Task 3.
2. **Lô không có chứng từ nào**: phải nhắc đủ các loại bắt buộc, không chỉ loại có bản ghi. Thuộc Task 3.
3. **Người lập không còn thuộc chi nhánh hoặc không tồn tại**: không gửi được cho người đó thì chuyển sang người phụ trách lô, không mất nhắc. Thuộc Task 6.
4. **Hai instance cùng chạy job**: chỉ một instance quét; instance còn lại ghi SKIPPED. Thuộc Task 5.
5. **Lô quá ETA nhiều tháng**: không gửi lại mỗi ngày vô hạn cho cùng một việc; log chống nhắc trùng theo ngày và loại giấy. Thuộc Task 5.

## File Structure

- Create `logistics-service/.../db/migration/V5__shipment_reminder.sql`: bảng `shipment_reminder_log`, `shipment_eta_history`.
- Modify `logistics-service/.../document/ShipmentDocumentChecklist.java`: thêm overload nhận cờ `customsRequired`.
- Create `logistics-service/.../reminder/ReminderPolicy.java`: logic thuần, không đọc DB.
- Create `logistics-service/.../reminder/ShipmentReminderJob.java`: đọc lô, gọi checklist và policy, phát sự kiện, ghi log.
- Create `logistics-service/.../reminder/ShipmentReminderLog.java`, `ShipmentReminderLogRepository.java`.
- Create `logistics-service/.../shipment/ShipmentEtaHistory.java`, `ShipmentEtaHistoryRepository.java`.
- Modify `logistics-service/.../shipment/ShipmentService.java`: cho sửa ETA khi IN_TRANSIT/ARRIVED.
- Modify `logistics-service/.../scan/LogisticsJobSpecs.java` (đổi tên thành job chung nếu cần; xem Task 5): thêm `JobSpec` cho nhắc.
- Modify `platform-service/.../notification/NotificationConsumer.java`: hai loại sự kiện mới, nhận người theo `recipientUserId`.
- Modify `platform-service/.../notification/NotificationTemplates.java`: mẫu `shipment.document_missing`, `shipment.overdue_documents`.
- Modify `logistics-service/.../shipment/ShipmentDtos.java`, `ShipmentService.java`: thêm `missingDocuments` vào `View` và danh sách.
- Modify OpenAPI `contracts/openapi/logistics-service.yaml`; regenerate `frontend/projects/api-client`.
- Modify `frontend/projects/fe-noibo/src/app/logistics/shipments/shipment-list.component.ts`, thêm cột; i18n tương ứng.
- Tests: `logistics-service/src/test/java/vn/xnk/logistics/reminder/ReminderPolicyTest.java`, `ShipmentReminderJobIT.java`; `shipment/ShipmentEtaUpdateIT.java`; `platform-service/.../notification/ShipmentReminderNotificationIT.java`; `frontend/.../shipment-list.logic.unit.spec.ts`.

## Task 1: Migration V5

**Files:**
- Create: `backend/logistics-service/src/main/resources/db/migration/V5__shipment_reminder.sql`
- Test: chạy qua `ShipmentReminderJobIT` (Task 5) và `ShipmentEtaUpdateIT` (Task 4)

**Interfaces:**
- Consumes: bảng `shipment` (V2).
- Produces: `shipment_reminder_log(id uuid pk, shipment_id uuid, document_type varchar(30), remind_on date, recipient_user_id uuid, kind varchar(20), created_at timestamptz, unique(shipment_id, document_type, remind_on, kind))`; `shipment_eta_history(id uuid pk, shipment_id uuid, old_eta timestamptz, new_eta timestamptz, actor_id uuid, at timestamptz)`, chỉ thêm (có trigger chặn UPDATE/DELETE như `shipment_status_history`).

- [ ] **Step 1: Viết migration.** Dùng trigger chặn sửa, xóa như V2 để lịch sử ETA không sửa được. Thêm GRANT cho role `xnk_logistics` như V1/V2.
- [ ] **Step 2: Chạy build để Flyway áp dụng.** Lệnh: `cd backend && ./mvnw -pl logistics-service -am -DskipTests package`. Kết quả mong đợi: BUILD SUCCESS.
- [ ] **Step 3: Không commit.**

## Task 2: Checklist với cờ tờ khai

**Files:**
- Modify: `backend/logistics-service/src/main/java/vn/xnk/logistics/document/ShipmentDocumentChecklist.java`
- Test: `backend/logistics-service/src/test/java/vn/xnk/logistics/document/ShipmentDocumentChecklistTest.java` (sửa hoặc thêm)

**Interfaces:**
- Consumes: `evaluate(ShipmentMode, ShipmentStatus, List<DocInput>)` hiện có.
- Produces: `evaluate(ShipmentMode mode, ShipmentStatus status, List<DocInput> docs, boolean customsRequiredOverride)`. Khi `customsRequiredOverride` là true, tờ khai được coi là bắt buộc bất kể trạng thái. Hàm cũ gọi hàm mới với `false`, hành vi cũ giữ nguyên.

- [ ] **Step 1: Viết test thất bại.** Lô ở `PLANNED`, `customsRequiredOverride = true`, không có tờ khai: `result.issues()` có BLOCKER `REQUIRED_MISSING` với `type == CUSTOMS_DECLARATION`. Test thứ hai: cùng đầu vào với `false` thì không có BLOCKER về tờ khai (giữ hành vi cũ).
- [ ] **Step 2: Chạy để thấy thất bại.** `cd backend && ./mvnw -pl logistics-service test -Dtest=ShipmentDocumentChecklistTest`. Kết quả mong đợi: FAIL, không có overload.
- [ ] **Step 3: Thêm overload.** Trong `evaluate`, thay `CUSTOMS_REQUIRED.contains(status)` bằng `customsRequiredOverride || CUSTOMS_REQUIRED.contains(status)`.
- [ ] **Step 4: Chạy lại.** Cùng lệnh, kết quả mong đợi: PASS.

## Task 3: ReminderPolicy (logic thuần)

**Files:**
- Create: `backend/logistics-service/src/main/java/vn/xnk/logistics/reminder/ReminderPolicy.java`
- Test: `backend/logistics-service/src/test/java/vn/xnk/logistics/reminder/ReminderPolicyTest.java`

**Interfaces:**
- Consumes: `ShipmentDocumentChecklist.Result`, `ShipmentStatus`, `Instant eta`, `LocalDate today` (theo `Asia/Ho_Chi_Minh`).
- Produces:
  - `enum ReminderKind { DOCUMENT_MISSING, OVERDUE_DOCUMENTS }`
  - `record Reminder(ReminderKind kind, DocumentType documentType, String documentNo)`
  - `static List<Reminder> decide(LocalDate today, Instant eta, ShipmentStatus status, ShipmentDocumentChecklist.Result result)`
  - Quy tắc: ETA null trả về rỗng. Trong 5 ngày trước ETA (kể cả ETA hôm nay) và có BLOCKER: mỗi loại giấy BLOCKER một `DOCUMENT_MISSING`. Quá ETA (ngày hôm nay > ngày ETA) và còn BLOCKER: một `OVERDUE_DOCUMENTS` gộp các loại, `documentType` null. Không có BLOCKER: rỗng.

- [ ] **Step 1: Viết test.** Năm ca: ETA null; còn 6 ngày (không nhắc); còn 5 ngày có thiếu tờ khai (một nhắc với `CUSTOMS_DECLARATION`); quá ETA 1 ngày (một `OVERDUE_DOCUMENTS`); lô không có chứng từ nào, ETA còn 3 ngày (nhắc đủ mọi loại BLOCKER).
- [ ] **Step 2: Chạy để thấy thất bại.** `cd backend && ./mvnw -pl logistics-service test -Dtest=ReminderPolicyTest`. Kết quả mong đợi: FAIL, lớp chưa tồn tại.
- [ ] **Step 3: Cài đặt `decide`.** Múi giờ là tham số của bên gọi; policy không tự gọi `LocalDate.now()`.
- [ ] **Step 4: Chạy lại.** Kết quả mong đợi: PASS, 5 ca.

## Task 4: Sửa ETA sau khi tàu đi

**Files:**
- Modify: `backend/logistics-service/src/main/java/vn/xnk/logistics/shipment/ShipmentService.java`
- Create: `backend/logistics-service/src/main/java/vn/xnk/logistics/shipment/ShipmentEtaHistory.java`, `ShipmentEtaHistoryRepository.java`
- Modify: `backend/logistics-service/src/main/java/vn/xnk/logistics/shipment/ShipmentStateMachine.java` (thêm `isEtaEditable`)
- Test: `backend/logistics-service/src/test/java/vn/xnk/logistics/shipment/ShipmentEtaUpdateIT.java`

**Interfaces:**
- Consumes: `ShipmentService.update(AccessContext, UUID, long, Write)` hiện có.
- Produces: `ShipmentStateMachine.isEtaEditable(ShipmentStatus)`: true cho `PLANNED`, `BOOKED`, `IN_TRANSIT`, `ARRIVED`. Khi lô ở `IN_TRANSIT` hoặc `ARRIVED`, `update` chỉ cho đổi `eta`; đổi các trường khác bị từ chối bằng `INVALID_STATE_TRANSITION`. Mỗi lần `eta` đổi thì ghi một bản `ShipmentEtaHistory(shipmentId, oldEta, newEta, actorId, at)`.

- [ ] **Step 1: Viết IT.** Lô ở `IN_TRANSIT`, gọi update đổi ETA: thành công, có đúng một bản lịch sử với giá trị cũ và mới. Đổi `carrier` cùng lúc: bị từ chối 409 hoặc 422 theo `ErrorCode.INVALID_STATE_TRANSITION` đã có. Lô `DELIVERED`: đổi ETA bị từ chối.
- [ ] **Step 2: Chạy để thấy thất bại.** `cd backend && ./mvnw -pl logistics-service -Dit.test=ShipmentEtaUpdateIT verify`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt.** Trong `update`: nếu trạng thái thuộc `IN_TRANSIT`/`ARRIVED`, so sánh các trường còn lại với bản hiện có; khác thì ném lỗi. Nếu `eta` đổi, lưu lịch sử trong cùng transaction.
- [ ] **Step 4: Chạy lại.** Kết quả mong đợi: PASS.

## Task 5: Job nhắc và chống nhắc trùng

**Files:**
- Create: `backend/logistics-service/src/main/java/vn/xnk/logistics/reminder/ShipmentReminderJob.java`, `ShipmentReminderLog.java`, `ShipmentReminderLogRepository.java`
- Modify: `backend/logistics-service/src/main/java/vn/xnk/logistics/scan/LogisticsJobSpecs.java` (thêm `JobSpec` cho nhắc; giữ tên lớp, không đổi job quét)
- Test: `backend/logistics-service/src/test/java/vn/xnk/logistics/reminder/ShipmentReminderJobIT.java`

**Interfaces:**
- Consumes: `ReminderPolicy.decide`, `ShipmentDocumentChecklist.evaluate(..., customsRequiredOverride)`, `LogisticsEventPublisher.publish`, `BatchSupport.runExclusively`.
- Produces:
  - `JobSpec` tên `shipment-document-reminder`, cron mặc định `0 0 8 * * *`, múi giờ `Asia/Ho_Chi_Minh`, khóa `logistics-shipment-reminder`, `manualRunnable = true`, `recordIdle = false`.
  - Với mỗi lô chưa DELIVERED/CLOSED/CANCELLED: tính `ReminderPolicy.decide`, bỏ qua nếu đã có bản `shipment_reminder_log` cùng `(shipment_id, document_type, remind_on, kind)` trong ngày, còn lại thì phát sự kiện và ghi log.
  - Người nhận: `recipientUserId` là người lập của chứng từ (`Document.createdBy`) với `DOCUMENT_MISSING`; với `OVERDUE_DOCUMENTS` là `Shipment` không có người lập riêng, nên gửi cho `shipment.createdBy`.

Lưu ý: `ShipmentReminderJob` chỉ ghi `shipment_reminder_log` sau khi phát sự kiện trong cùng transaction (outbox).

- [ ] **Step 1: Viết IT.** Dựng lô ETA còn 5 ngày, chưa có tờ khai: chạy job, có đúng một sự kiện `shipment.document_missing` trong outbox với `recipientUserId`, có một dòng log. Chạy job lần hai cùng ngày: không có sự kiện mới. Hai luồng gọi đồng thời: chỉ một chạy, lần kia `SKIPPED`.
- [ ] **Step 2: Chạy để thấy thất bại.** `cd backend && ./mvnw -pl logistics-service -Dit.test=ShipmentReminderJobIT verify`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt.** Dùng `BatchSupport.runExclusively` quanh toàn bộ lượt quét. Lấy danh sách lô bằng truy vấn không phân quyền phạm vi, vì job là hệ thống (không có `AccessContext`).
- [ ] **Step 4: Chạy lại.** Kết quả mong đợi: PASS.

## Task 6: Thông báo cho người nhận đã định sẵn

**Files:**
- Modify: `backend/platform-service/src/main/java/vn/xnk/platform/notification/NotificationConsumer.java`
- Modify: `backend/platform-service/src/main/java/vn/xnk/platform/notification/NotificationTemplates.java`
- Test: `backend/platform-service/src/test/java/vn/xnk/platform/notification/ShipmentReminderNotificationIT.java`

**Interfaces:**
- Consumes: sự kiện `shipment.document_missing` và `shipment.overdue_documents` (payload có `recipientUserId`, `shipmentId`, `no`, `documentType`, `documentNo`, `etaDate`).
- Produces: nhánh xử lý mới trong `onBusinessEvent`: gửi đúng một người có `user_id = recipientUserId`, nếu người này tồn tại trong `platform.notification_recipient`. Nếu người nhận không còn trong `platform.notification_recipient` (Review Focus 3), chuyển cho người có `shipment:manage` trong chi nhánh của lô. Thêm mẫu `shipment.document_missing` và `shipment.overdue_documents` (bản `vi` và `en`).

- [ ] **Step 1: Viết IT.** Sự kiện `shipment.document_missing` tới người nhận tồn tại: có một thông báo cho người đó. Người nhận không tồn tại: có một thông báo cho người có `shipment:manage` trong chi nhánh. Chạy hai lần cùng `eventId`: không trùng.
- [ ] **Step 2: Chạy để thấy thất bại.** `cd backend && ./mvnw -pl platform-service -Dit.test=ShipmentReminderNotificationIT verify`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt** theo mô tả trong Interfaces.
- [ ] **Step 4: Chạy lại.** Kết quả mong đợi: PASS.

## Task 7: API và client

**Files:**
- Modify: `backend/logistics-service/src/main/java/vn/xnk/logistics/shipment/ShipmentDtos.java`, `ShipmentService.java`
- Modify: `specs/001-xnk-trade-management/contracts/openapi/logistics-service.yaml`
- Regenerate: `frontend/projects/api-client`

**Interfaces:**
- Produces: `ShipmentDtos.View` có thêm `List<MissingDocument> missingDocuments` (`MissingDocument(DocumentType type, String state)`, state là `MISSING`, `REJECTED`, `DRAFT`, `SUBMITTED`). Chỉ điền các loại BLOCKER. Danh sách rỗng nghĩa là đủ giấy.

- [ ] **Step 1: Viết test contract** trong `LogisticsContractConformanceIT` cho trường mới.
- [ ] **Step 2: Chạy để thấy thất bại.** `cd backend && ./mvnw -pl logistics-service -Dit.test=LogisticsContractConformanceIT verify`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Thêm trường** vào DTO và OpenAPI, rồi chạy `cd frontend && npm run generate:api-client`.
- [ ] **Step 4: Chạy lại.** Kết quả mong đợi: PASS.

## Task 8: Cột "thiếu giấy" trên danh sách lô

**Files:**
- Modify: `frontend/projects/fe-noibo/src/app/logistics/shipments/shipment-list.component.ts`
- Create: `frontend/projects/fe-noibo/src/app/logistics/shipments/shipment-list.logic.ts`
- Test: `frontend/projects/fe-noibo/src/app/logistics/shipments/shipment-list.logic.unit.spec.ts`

**Interfaces:**
- Produces: `missingDocumentsText(items: MissingDocument[]): string`. Trả về chuỗi rỗng nếu không thiếu; danh sách nhãn các loại thiếu cách nhau bằng dấu phẩy nếu có. Dùng `documentCheckStateLabel` đã có để dịch.

- [ ] **Step 1: Viết test Vitest.** Ba ca: không thiếu (chuỗi rỗng), thiếu một loại, thiếu hai loại (nối bằng dấu phẩy).
- [ ] **Step 2: Chạy để thấy thất bại.** `cd frontend && npm run test:unit -- shipment-list`. Kết quả mong đợi: FAIL.
- [ ] **Step 3: Cài đặt** và thêm `<th>`/`<td>` vào bảng.
- [ ] **Step 4: Chạy lại.** Kết quả mong đợi: PASS. Sau đó `cd frontend && node scripts/check-i18n.mjs`, kết quả mong đợi: không có khóa thiếu.

## Task 9: Kiểm tra toàn bộ

- [ ] **Step 1: Backend.** `cd backend && ./mvnw verify`. Kết quả mong đợi: BUILD SUCCESS, mọi test pass.
- [ ] **Step 2: Frontend.** `cd frontend && npm run test:unit && npm run build`. Kết quả mong đợi: pass và build thành công.
- [ ] **Step 3: Báo cáo** lệnh và kết quả từng bước. Không báo xong nếu có lệnh chưa chạy.

---

Kế hoạch này được viết ngày 2026-12-20. Không có commit nào được tạo.
