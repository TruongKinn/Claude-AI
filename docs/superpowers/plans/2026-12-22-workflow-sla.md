# Quy trình liên thị trường và SLA: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Đơn xuất VN → KR chạy theo quy trình JSON cấu hình được, có sơ đồ và SLA.

**Architecture:** Package `vn.xnk.platform.workflow` trong platform-service. Phần lõi (parser, engine, SLA) là Java thuần; consumer Kafka, REST và job bọc bên ngoài. State machine nghiệp vụ hiện có không đổi.

**Tech Stack:** Java 21, Spring Boot 4.1.0, PostgreSQL, Flyway, Kafka, ShedLock, Angular 22, ng-zorro 22. Không thêm dependency.

**Spec:** `docs/superpowers/specs/2026-12-22-workflow-sla-design.md`

## Global Constraints

- Không sửa migration đã commit. Mới: master `V8__workflow.sql`, platform `V1006__workflow.sql`.
- Cờ `xnk.workflow.enabled`, mặc định `false`.
- Không đổi schema sự kiện Kafka.
- Kiểm tra quyền và chi nhánh ở backend.
- Trễ hạn chỉ cảnh báo, không chặn.
- Chuỗi giao diện có cả `vi` và `en` (`node scripts/check-i18n.mjs`).
- Chỉ commit khi người dùng yêu cầu (CLAUDE.md). Bước "Commit" bên dưới chờ sự đồng ý đó.

## Review Focus

1. Hai nhánh hoàn thành cùng lúc: nút gộp chuyển READY đúng một lần (Task 6).
2. Sự kiện lô hàng đến trước khi nút READY: không bị mất (Task 3).
3. Đơn có nhiều lô hàng: nút EVENT xong theo lô đầu tiên, sự kiện sau bị bỏ qua (Task 6).
4. Thiếu chi nhánh KR khai trong định nghĩa: chặn phát hành, báo rõ (Task 5).
5. SLA bắt đầu ngoài giờ hoặc ngày lễ: tính từ giờ làm kế tiếp (Task 4).

Đường dẫn gốc: `W = backend/platform-service/src/main/java/vn/xnk/platform/workflow`, `T = backend/platform-service/src/test/java/vn/xnk/platform/workflow`.
Lệnh test: `cd backend && ./mvnw -pl platform-service -am verify`.
Mỗi task theo chu trình: viết test, chạy thấy fail, cài đặt, chạy thấy pass, commit.

---

### Task 1: Master: quyền, quốc gia chi nhánh, API nội bộ

**Files:** Create `backend/master-service/src/main/resources/db/migration/V8__workflow.sql`, `.../master/workflow/InternalWorkflowRefController.java`, test `InternalWorkflowRefIT.java`. Modify `master/branch/{Branch,BranchService}.java` và DTO chi nhánh, OpenAPI contract của master.

**Produces:** `GET /internal/workflow-refs/partners/{id}` → `{country}`; `GET /internal/workflow-refs/branches` → `[{id, code, countryCode, timezone}]` (chỉ token dịch vụ, như `InternalApprovalThresholdController`). Quyền `workflow:read` (mọi vai trò nội bộ), `workflow:publish` (`QUAN_TRI`). `branch.country_code char(2) NOT NULL DEFAULT 'VN'`.

- [ ] Test: `existingBranchesDefaultToVn` (countryCode == "VN"); `partnerCountryReturned` (== "KR"); `userTokenIsRejected` (403)
- [ ] Cài đặt; trường `countryCode` trong request tạo/sửa chi nhánh là tùy chọn
- [ ] `./mvnw -pl master-service -am verify` pass; commit `feat(workflow): branch country and workflow refs`

### Task 2: Parser và kiểm tra định nghĩa

**Files:** Create `W/definition/{WorkflowDefinition,NodeDef,SlaDef,DefinitionValidator}.java`; Test `T/DefinitionValidatorTest.java`.

**Produces:**
- `record WorkflowDefinition(String key, Trigger trigger, Map<String,String> branches, List<NodeDef> nodes)`; `record Trigger(String direction, String partnerCountry)`
- `record NodeDef(String id, String name, String market, NodeType type, String permission, List<String> after, String onReject, String event, Map<String,String> when, SlaDef sla)`
- `record SlaDef(int hours, CalendarType calendar, int warnBeforeHours)`
- `List<Problem> DefinitionValidator.validate(WorkflowDefinition d)`; `record Problem(String nodeId, String code)`

`trigger` là `{"direction":"EXPORT","partnerCountry":"KR"}`; `branches` ánh xạ thị trường khác VN sang mã chi nhánh, ví dụ `{"KR":"BUSAN"}`; VN lấy chi nhánh của đơn.

Sự kiện hỗ trợ: `order.approved`, `shipment.status_changed`.

- [ ] Test: mã lỗi `DUPLICATE_ID`, `UNKNOWN_AFTER`, `CYCLE`, `UNKNOWN_PERMISSION`, `UNSUPPORTED_EVENT`, `BAD_ON_REJECT` (không phải nút tổ tiên), `BAD_SLA` (hours <= 0 hoặc warnBefore >= hours); JSON mẫu 12 bước → danh sách rỗng
- [ ] Cài đặt; lưu mẫu tại `platform-service/src/main/resources/workflow/export-vn-kr.json` theo bảng mục 12 của spec
- [ ] Test pass; commit

### Task 3: Engine thuần

**Files:** Create `W/engine/{WorkflowEngine,RunState,NodeState,NodeStatus}.java`; Test `T/WorkflowEngineTest.java`.

**Produces:** `NodeStatus {WAITING, READY, DONE, PAUSED, REJECTED, CANCELLED}`; `record NodeState(String id, NodeStatus status, Instant readyAt, Instant doneAt, Instant eventSeenAt)`; `record RunState(Map<String,NodeState> nodes)`; các hàm `start(def, now)`, `complete(def, state, nodeId, now)`, `eventSeen(def, state, nodeId, now)`, `reject(def, state, nodeId, now)`, `cancel(state)`, đều trả `RunState`.

- [ ] Test: nút đầu READY; hai nhánh cùng READY; nút gộp chờ đủ; `complete` nút WAITING ném `INVALID_STATE_TRANSITION`; `eventSeen` trên nút WAITING được nhớ và nút DONE ngay khi tới lượt; `reject` đưa nút `onReject` về READY và mọi nút sau về WAITING, giữ `eventSeenAt`; `cancel` không đụng nút DONE
- [ ] Cài đặt; test pass; commit

### Task 4: Tính SLA

**Files:** Create `W/sla/{SlaCalculator,BusinessCalendar}.java`; Test `T/SlaCalculatorTest.java`.

**Produces:** `record BusinessCalendar(ZoneId zone, LocalTime open, LocalTime close, Set<DayOfWeek> workdays, Set<LocalDate> holidays)`; `Instant dueAt(Instant readyAt, SlaDef sla, BusinessCalendar cal, Duration paused)`.

- [ ] Test (08:00-17:00, T2-T6): `2027-01-08T16:00+07:00` + 8 giờ → `2027-01-11T15:00+07:00`; bắt đầu thứ Bảy → tính từ 08:00 thứ Hai; thứ Hai là ngày lễ → `2027-01-12T15:00+07:00`; cùng thời điểm với múi `Asia/Seoul` cho kết quả theo giờ Hàn; `CALENDAR` 48 giờ cộng thẳng; `paused` 2 giờ làm việc dời hạn 2 giờ làm việc
- [ ] Cài đặt; test pass; commit

### Task 5: Lưu trữ và API định nghĩa, lịch

**Files:** Create `platform-service/src/main/resources/db/migration/V1006__workflow.sql` (6 bảng mục 6 spec), `W/{DefinitionRepository,DefinitionController,CalendarController,MasterRefClient}.java`; Test `T/DefinitionApiIT.java` (extends `AbstractPlatformIT`). Modify `contracts/openapi/platform-service.yaml`.

**Consumes:** Task 1, 2, 4. **Produces:** `POST /workflows/definitions`, `POST /workflows/definitions/{id}/publish`, `PUT /workflows/calendars/{country}` (giờ mở, đóng, ngày lễ), đều cần `workflow:publish`; `Optional<Published> DefinitionRepository.latest(Trigger t)`. Lịch mặc định VN, KR: T2-T6 08:00-17:00, chưa có ngày lễ (quản trị nhập).

- [ ] Test: bản nháp lỗi trả 422 kèm `nodeId`; publish tăng version; sửa bản đã publish trả 409; chi nhánh không tồn tại trong `branches` chặn publish; người thiếu quyền nhận 403
- [ ] Cài đặt; test pass; commit

### Task 6: Consumer sự kiện

**Files:** Create `W/{WorkflowConsumer,InstanceRepository,WorkflowService}.java`; Test `T/WorkflowConsumerIT.java`.

**Consumes:** `IdempotentEventHandler.handle(consumer, eventId, action)`, consumer name `platform.workflow`. **Produces:** `WorkflowService.apply(UUID instanceId, BiFunction<WorkflowDefinition,RunState,RunState> change, UUID actor, String reason)`, khóa dòng instance bằng `FOR UPDATE` và ghi `workflow_history`.

- [ ] Test: `order.created` EXPORT tới đối tác KR tạo một lượt chạy; đối tác US hoặc đơn IMPORT không tạo; cờ tắt không tạo; `order.approved` hoàn thành `order_ok`; `shipment.status_changed` `toStatus=BOOKED` khớp theo `orderId`; lô thứ hai không đổi gì; phát lại cùng eventId không đổi gì; `order.cancelled` hủy lượt chạy; hai `apply` song song cho `documents` và `booking` cho ra một lần READY của nút gộp
- [ ] Cài đặt; lỗi gọi master ném ra để Kafka retry
- [ ] Test pass; commit

### Task 7: API thao tác và xem

**Files:** Create `W/InstanceController.java`; Test `T/InstanceApiIT.java`.

**Produces:** `GET /workflows/instances?orderId=`, `GET /workflows/instances/{id}`, `POST .../nodes/{nodeId}/{complete|reject|pause|resume}` body `{reason}`. View: `{id, key, version, orderId, nodes:[{id,name,market,after,status,slaState,assignees,nextAssignees,readyAt,dueAt,doneAt,elapsedSeconds,remainingSeconds}]}`, `slaState` là `ON_TRACK|WARNING|OVERDUE|NONE`. Người phụ trách lấy từ `RecipientDirectory.internalWith(permission, branchId, true)`.

- [ ] Test: đúng quyền đúng chi nhánh → 200; thiếu quyền → 403; chi nhánh VN bấm nút KR → 403; `complete` nút EVENT → 409; `reject`, `pause` thiếu lý do → 422; GET của người ngoài cả hai chi nhánh → 404
- [ ] Cài đặt; test pass; commit

### Task 8: Job cảnh báo

**Files:** Create `W/SlaAlertJob.java`; Modify `notification/{NotificationPublisher hoặc NotificationTemplates}.java` khi cần; Test `T/SlaAlertJobIT.java`.

- [ ] Test: sắp trễ báo người phụ trách một lần; quá hạn báo thêm người có `order:approve` của chi nhánh một lần; chạy lại không gửi trùng; nút PAUSED không báo
- [ ] Cài đặt `@Scheduled` mỗi phút với `@SchedulerLock`; test pass; commit

### Task 9: Component timeline

**Files:** Create `frontend/projects/shared-ui/src/lib/workflow/{workflow-timeline.component.ts,layout.ts,layout.spec.ts}`; export trong public API của shared-ui.

**Produces:** `layout(nodes): {nodes:{id,x,y}[], edges:{from,to}[]}`; `<xnk-workflow-timeline [nodes] (nodeSelect)>`.

- [ ] Test: cột = độ sâu dài nhất theo `after`; hai nhánh khác hàng cùng cột; không nút nào chồng nhau
- [ ] Cài đặt SVG; màu theo mục 9 spec, luôn kèm chữ và mã nước
- [ ] `npx vitest run` pass; commit

### Task 10: Màn hình và E2E

**Files:** Create `frontend/projects/fe-noibo/src/app/workflow/` (xem lượt chạy kèm panel chi tiết; tải lên và phát hành JSON; lịch nghỉ), `frontend/e2e/workflow-sla.spec.ts`. Modify route, menu (ẩn theo quyền), form chi nhánh (thêm quốc gia), i18n vi và en; sinh lại client bằng `npm run generate:api-client`.

- [ ] Test: panel hiện người phụ trách, người làm tiếp, hạn, còn lại; lỗi API hiện thông báo; E2E: publish mẫu, tạo đơn xuất KR, duyệt đơn, thấy `kr_confirm` READY
- [ ] Cài đặt; `npm run test:unit`, `npm run build`, `node scripts/check-i18n.mjs`, `npm run test:e2e` pass; commit

## Rollback

Đặt `xnk.workflow.enabled=false`. Bảng và cột mới để nguyên, flow cũ không đọc chúng.
