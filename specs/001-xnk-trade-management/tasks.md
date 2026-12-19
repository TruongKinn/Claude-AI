---

description: "Task list for XNK multi-branch import-export management system"
---

# Tasks: Hệ thống quản lý xuất nhập khẩu đa chi nhánh (XNK)

**Input**: Design documents from `/specs/001-xnk-trade-management/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Có. Spec không yêu cầu TDD, nhưng plan cam kết test-first cho logic quyền, thuế, tỷ giá và máy trạng thái (gate G5, [research.md](./research.md) R27), và SC-001, SC-002, SC-008 chỉ chứng minh được bằng test sinh tự động. Test của mỗi story **phải viết trước và thấy thất bại** trước khi cài đặt.

**Organization**: Task nhóm theo user story để làm và kiểm thử độc lập. Thứ tự phase theo ưu tiên của spec (P1, P2, P3). Plan đánh số cột mốc khác (M5 trước M6 và M7); hai thứ tự đều hợp lệ vì US7 không chặn US5, US6. Ánh xạ: US1=M1, US2=M2, US3=M3, US4=M4, US5=M6, US6=M7, US7=M5.

**Constitution**: [.specify/memory/constitution.md](../../.specify/memory/constitution.md) vẫn là template chưa điền, nên chưa có nguyên tắc ràng buộc nào được áp vào task. Nên chạy `/speckit-constitution` trước khi `/speckit-implement`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Chạy song song được (khác tệp, không phụ thuộc task chưa xong)
- **[Story]**: US1 đến US7, ánh xạ tới user story trong spec
- Ràng buộc trường dữ liệu được **trích dẫn** về [data-model.md](./data-model.md) theo dạng `data-model.md` + `bảng.cột`, không chép lại quy tắc ở đây. Chỗ nào task bổ sung hoặc thu hẹp quy tắc gốc thì nói rõ.

## Path Conventions

Theo cấu trúc ở [plan.md](./plan.md): `backend/` (Maven đa module), `frontend/` (Angular workspace), `deploy/` (hạ tầng), `docs/`, `tests/perf/`. Gói Java là `vn.xnk.<service>.<module>`, nên tệp nằm ở `backend/<service>/src/main/java/vn/xnk/<service-ngắn>/<module>/`. Viết tắt trong mô tả: `M` = `backend/master-service/src/main/java/vn/xnk/master`, `T` = `backend/trade-service/src/main/java/vn/xnk/trade`, `L` = `backend/logistics-service/src/main/java/vn/xnk/logistics`, `F` = `backend/finance-service/src/main/java/vn/xnk/finance`, `P` = `backend/platform-service/src/main/java/vn/xnk/platform`, `C` = `backend/xnk-common/src/main/java/vn/xnk/common`. Test dùng cùng quy ước với `src/test/java`. Frontend nội bộ: `FN` = `frontend/projects/fe-noibo/src/app`; đối tác: `FD` = `frontend/projects/fe-doitac/src/app`; thư viện chung: `SU` = `frontend/projects/shared-ui/src/lib`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Khởi tạo repo, build và hạ tầng chạy cục bộ (cột mốc M0)

- [X] T001 Tạo parent `backend/pom.xml` (Maven đa module: `xnk-common` và 5 service, Java 21, BOM Spring Boot 4.1.x, surefire/failsafe, OWASP dependency-check) cùng Maven Wrapper `backend/mvnw`, `backend/mvnw.cmd`, `backend/.mvn/wrapper/maven-wrapper.properties`
- [X] T002 [P] Tạo `backend/xnk-common/pom.xml` (security resource server, data-jpa, kafka, data-redis, Bucket4j, Flyway, Resilience4j, Micrometer, OpenTelemetry, springdoc, Testcontainers, ArchUnit)
- [X] T003 [P] Tạo `backend/master-service/pom.xml` và lớp khởi động `backend/master-service/src/main/java/vn/xnk/master/MasterServiceApplication.java`
- [X] T004 [P] Tạo `backend/trade-service/pom.xml` và `backend/trade-service/src/main/java/vn/xnk/trade/TradeServiceApplication.java`
- [X] T005 [P] Tạo `backend/logistics-service/pom.xml` và `backend/logistics-service/src/main/java/vn/xnk/logistics/LogisticsServiceApplication.java`
- [X] T006 [P] Tạo `backend/finance-service/pom.xml` và `backend/finance-service/src/main/java/vn/xnk/finance/FinanceServiceApplication.java`
- [X] T007 [P] Tạo `backend/platform-service/pom.xml` và `backend/platform-service/src/main/java/vn/xnk/platform/PlatformServiceApplication.java`
- [X] T008 [P] Viết `docs/dev-setup.md` (nâng Node lên ≥ 22.22.3, cài JDK 21, cấp ≥ 8 GB cho Docker) và `scripts/check-prereqs.ps1` báo lỗi khi phiên bản thấp hơn yêu cầu ([research.md](./research.md) R1, R2)
- [X] T009 Tạo Angular workspace `frontend/angular.json`, `frontend/package.json`, `frontend/tsconfig.json` với hai ứng dụng `fe-noibo`, `fe-doitac` và hai thư viện `shared-ui`, `api-client` (Angular 22, TypeScript 6). Phụ thuộc T008: Node phải đã được nâng
- [X] T010 [P] Cấu hình ng-zorro-antd 22 và Angular i18n (vi, en) cho `frontend/projects/fe-noibo/` (`angular.json` mục i18n, `src/locale/messages.vi.xlf`, `src/locale/messages.en.xlf`)
- [X] T011 [P] Cấu hình ng-zorro-antd 22 và Angular i18n cho `frontend/projects/fe-doitac/` (mặc định `en`, `src/locale/messages.en.xlf`, `src/locale/messages.vi.xlf`)
- [X] T012 Tạo `deploy/docker-compose.yml` (PostgreSQL 19, Redis, Kafka KRaft, OpenSearch, MinIO, Keycloak, ClamAV, MailHog, kèm healthcheck) và `deploy/.env.example`
- [X] T013 [P] Tạo `deploy/postgres/init/01-schemas.sql`: năm schema `master`, `trade`, `logistics`, `finance`, `platform`, mỗi schema một role riêng chỉ ghi được schema của mình (gate G4)
- [X] T014 [P] Tạo `deploy/nginx/nginx.conf`: tên miền `noibo.localhost` và `doitac.localhost`, định tuyến `/api/<service>/` giữ nguyên đường dẫn, chặn `/internal/`, nâng cấp WebSocket, `limit_req` theo IP, chọn ngôn ngữ `/vi/` và `/en/`
- [X] T015 [P] Tạo `.github/workflows/ci.yml` (build và test backend, lint, test, build frontend, chạy `scripts/check-prereqs.ps1`)
- [X] T016 [P] Cập nhật `.gitignore`, tạo `.editorconfig` và `deploy/.gitignore` (bỏ qua `deploy/.env.local`, không bao giờ commit bí mật)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Thư viện dùng chung `xnk-common`, đường ống kiểm toán, Keycloak và khung frontend. Mọi user story đều cần.

**⚠️ CRITICAL**: Không user story nào được bắt đầu trước khi phase này xong.

### Thư viện dùng chung (backend)

- [X] T017 [P] Tạo migration chung `backend/xnk-common/src/main/resources/db/common/V0__common_tables.sql`: bảng hạ tầng của [data-model.md](./data-model.md) mục 0, gồm `outbox_event.published_at`, `processed_event.event_id`, `idempotency_key.request_hash`, `idempotency_key.expires_at` và `shedlock`
- [X] T018 [P] Tạo `C/event/EventEnvelope.java` và JSON Schema cho từng `eventType` của [contracts/events.md](./contracts/events.md) (16 loại, gồm `audit.entry`) trong `backend/xnk-common/src/main/resources/events/<eventType>.v1.json`
- [X] T019 [P] Tạo `C/web/ProblemDetailsAdvice.java` và `C/web/ErrorCode.java` (RFC 9457, mã lỗi ở [contracts/api-conventions.md](./contracts/api-conventions.md) mục 3 và [contracts/permissions.md](./contracts/permissions.md) mục 5)
- [X] T020 [P] Tạo `C/util/Money.java`, `C/util/CurrencyScale.java`, `C/util/BusinessDates.java` (múi giờ `Asia/Ho_Chi_Minh`, UTC cho thời điểm), `C/util/Ids.java` (UUIDv7); làm tròn `HALF_UP` theo `currency.scale` ([data-model.md](./data-model.md) `currency.scale`) (R12, R26, FR-035)
- [X] T021 [P] Tạo `C/web/CursorPage.java`, `C/web/CursorCodec.java`, `C/web/OffsetPage.java`, `C/web/ETagSupport.java` (phân trang cursor và offset, `If-Match`, `428` khi thiếu)
- [X] T022 [P] Tạo `backend/xnk-common/src/main/resources/messages_vi.properties`, `messages_en.properties` và `C/web/MessageConfig.java` (chọn theo `Accept-Language`)
- [X] T023 Tạo `C/security/MultiIssuerSecurityConfig.java`: resource server chấp nhận hai issuer `xnk-internal` và `xnk-partner`, mở `/actuator/health/**`, `401` cho token sai (R6)
- [X] T024 Tạo `C/security/AccessContext.java`, `AccessContextClient.java` (gọi `/internal/users/{sub}/access-context` với Resilience4j), `AccessContextCache.java` (Redis TTL 3 phút, dùng bản cũ tối đa 10 phút rồi từ chối) và `AccessContextInvalidationConsumer.java` (sự kiện `user.scope_changed`) (R7)
- [X] T025 Tạo `C/security/RequiresPermission.java` và `C/security/PermissionAspect.java` (trả `403` khi thiếu permission)
- [X] T026 Tạo `C/security/ScopeSpecifications.java` và `C/security/ScopedRepository.java`: lọc theo `branch_id`, `partner_id`, `currency`; AND giữa loại khác nhau, OR trong cùng loại; mặc định từ chối khi thiếu phạm vi chi nhánh; truy cập theo id ngoài phạm vi trả `404` ([contracts/permissions.md](./contracts/permissions.md) mục 4) (R8, FR-004)
- [X] T027 Tạo outbox `C/outbox/OutboxEvent.java`, `OutboxRepository.java`, `OutboxWriter.java`, `OutboxRelay.java` (đọc bằng `FOR UPDATE SKIP LOCKED`, khóa phân vùng là `aggregateId`) (R10)
- [X] T028 Tạo `C/messaging/KafkaConsumerConfig.java` (thử lại 1s, 5s, 30s, 2 phút rồi sang `<topic>.<group>.dlt`) và `C/messaging/IdempotentEventHandler.java` (ghi `processed_event` cùng transaction)
- [X] T029 [P] Tạo `C/idempotency/IdempotencyFilter.java` và `IdempotencyKeyRepository.java` (cùng khóa và cùng nội dung trả lại phản hồi cũ kèm `Idempotency-Replayed`, khác nội dung trả `422 IDEMPOTENCY_KEY_REUSED`) (R17, FR-010)
- [X] T030 [P] Tạo `C/ratelimit/RateLimitFilter.java`, `RateLimitProperties.java` và `backend/xnk-common/src/main/resources/rate-limits.yml` (Bucket4j với Redis, `429` kèm `Retry-After`, `X-RateLimit-Remaining`) (R23)
- [X] T031 [P] Tạo `C/audit/SensitiveDataMasker.java`, `AuditPublisher.java` (phát `audit.entry` qua outbox) và `Audited.java` + `AuditedAspect.java`
- [X] T032 [P] Tạo `C/batch/ShedLockConfig.java` và `C/batch/BatchSupport.java` (job chạy lại từ điểm dừng, ghi lỗi theo bản ghi, không chạy trùng đồng thời) (R21)
- [X] T033 [P] Tạo `C/observability/ObservabilityAutoConfig.java` và `backend/xnk-common/src/main/resources/logback-spring.xml` (log JSON có `traceId`, che dữ liệu nhạy cảm, health liveness và readiness tách riêng) (R24)
- [X] T034 [P] Tạo test hạ tầng `backend/xnk-common/src/test/java/vn/xnk/common/testsupport/InfraContainers.java` (Testcontainers: PostgreSQL, Kafka, Redis, OpenSearch, MinIO, Keycloak, ClamAV) và `TestTokens.java` (JWT cho hai realm)
- [X] T035 [P] Tạo `backend/xnk-common/src/test/java/vn/xnk/common/testsupport/ContractConformanceSupport.java`: so khớp `operationId`, đường dẫn, phương thức và `x-required-permission` của ứng dụng với `contracts/openapi/<service>.yaml`
- [X] T036 [P] Tạo `backend/xnk-common/src/test/java/vn/xnk/common/arch/ArchitectureRulesTest.java` (ArchUnit: controller không gọi repository, repository nghiệp vụ phải qua `AccessContext`, không import chéo service)

### Kiểm thử nền tảng

- [X] T037 [P] Viết `backend/xnk-common/src/test/java/vn/xnk/common/web/ProblemDetailsAdviceTest.java`
- [X] T038 [P] Viết `backend/xnk-common/src/test/java/vn/xnk/common/outbox/OutboxRelayIT.java` (ghi trong cùng transaction, giữ thứ tự theo `aggregateId`, không mất sự kiện khi relay dừng giữa chừng)
- [X] T039 [P] Viết `backend/xnk-common/src/test/java/vn/xnk/common/idempotency/IdempotencyFilterIT.java`
- [X] T040 [P] Viết `backend/xnk-common/src/test/java/vn/xnk/common/ratelimit/RateLimitFilterIT.java`
- [X] T041 [P] Viết `backend/xnk-common/src/test/java/vn/xnk/common/security/AccessContextCacheIT.java` (xóa cache khi có `user.scope_changed`, từ chối sau 10 phút khi master không trả lời)
- [X] T042 [P] Viết `backend/xnk-common/src/test/java/vn/xnk/common/security/ScopeSpecificationsTest.java` (AND khác loại, OR cùng loại, mặc định từ chối chi nhánh)
- [X] T043 [P] Viết `backend/xnk-common/src/test/java/vn/xnk/common/util/MoneyTest.java` và `BusinessDatesTest.java`

### Cấu hình từng service

- [X] T044 [P] Tạo `backend/master-service/src/main/resources/application.yml` (Flyway schema `master` gồm `db/common`, Kafka, Redis, bảo mật hai issuer, cổng)
- [X] T045 [P] Tạo `backend/trade-service/src/main/resources/application.yml` (schema `trade`)
- [X] T046 [P] Tạo `backend/logistics-service/src/main/resources/application.yml` (schema `logistics`, MinIO, ClamAV)
- [X] T047 [P] Tạo `backend/finance-service/src/main/resources/application.yml` (schema `finance`)
- [X] T048 [P] Tạo `backend/platform-service/src/main/resources/application.yml` (schema `platform`, OpenSearch, SMTP, WebSocket)

### Đường ống kiểm toán (FR-030, FR-031)

- [X] T049 Tạo `backend/platform-service/src/main/resources/db/migration/V1__audit_log.sql`: bảng `audit_log` chỉ thêm, trigger chặn `UPDATE` và `DELETE`, thu hồi quyền sửa của role ứng dụng; trích [data-model.md](./data-model.md) `audit_log.source_event_id`, `audit_log.kind`
- [X] T050 Tạo `P/audit/AuditLogEntry.java`, `AuditLogRepository.java`, `AuditConsumer.java` (tiêu thụ `xnk.audit.v1`, idempotent, che dữ liệu nhạy cảm)
- [X] T051 Tạo `P/audit/AuditLogController.java` theo `GET /audit-logs` trong [platform-service.yaml](./contracts/openapi/platform-service.yaml) (quyền `audit:view`, lọc theo phạm vi)
- [X] T052 Viết `backend/platform-service/src/test/java/vn/xnk/platform/audit/AuditLogIT.java` (không sửa, không xóa được; bản ghi ACCESS và CHANGE; giá trị nhạy cảm đã che)

### Keycloak

- [X] T053 [P] Tạo `deploy/keycloak/realm-xnk-internal.json` (client `fe-noibo` dùng PKCE, MFA, chống brute-force, client dịch vụ cho `/internal`)
- [X] T054 [P] Tạo `deploy/keycloak/realm-xnk-partner.json` (client `fe-doitac`, giao diện đăng nhập tiếng Anh, chính sách phiên chặt hơn)

### Khung frontend

- [X] T055 Tạo `frontend/scripts/generate-api-client.mjs` và `frontend/openapitools.json` sinh client vào `frontend/projects/api-client/src/lib/<service>/` từ `specs/001-xnk-trade-management/contracts/openapi/*.yaml` (không sửa tay)
- [X] T056 [P] Tạo `SU/auth/auth.service.ts` (OIDC Authorization Code với PKCE, cấu hình theo realm) và `SU/auth/auth.interceptor.ts`
- [X] T057 [P] Tạo `SU/access/access-context.store.ts` (gọi `GET /me`), `SU/access/permission.guard.ts`, `SU/access/has-permission.directive.ts` (lớp trải nghiệm, FR-005; backend luôn kiểm tra lại)
- [X] T058 [P] Tạo `SU/http/problem-details.interceptor.ts`, `SU/http/idempotency-key.interceptor.ts`, `SU/http/rate-limit-retry.interceptor.ts`
- [X] T059 [P] Tạo `SU/layout/app-shell.component.ts` (điều hướng theo quyền, chuyển ngôn ngữ, chỗ cho chuông thông báo) và `SU/layout/branch-switcher.component.ts`
- [X] T060 [P] Tạo `SU/table/data-table.component.ts` (nz-table, phân trang cursor), `SU/table/filter-bar.component.ts`, `SU/timeline/status-timeline.component.ts`
- [X] T061 [P] Tạo `frontend/vitest.config.ts`, `frontend/playwright.config.ts`, `frontend/e2e/support/login.ts`

**Checkpoint**: Nền tảng sẵn sàng, các user story có thể bắt đầu.

---

## Phase 3: User Story 1 - Truy cập theo vai trò và phạm vi (Priority: P1) 🎯 MVP

**Goal**: Người dùng đăng nhập và chỉ thấy, chỉ làm được việc thuộc vai trò và phạm vi (chi nhánh, đối tác, đồng tiền, ngưỡng giá trị) của mình. Gồm danh mục nền: người dùng, chi nhánh, đối tác, sản phẩm, mã HS, đồng tiền.

**Independent Test**: Hai người dùng khác vai trò và phạm vi truy cập cùng danh sách và thử cùng thao tác; mỗi người chỉ thấy dữ liệu của mình, thao tác ngoài quyền bị từ chối (kể cả khi gọi API trực tiếp). Kịch bản US1 ở [quickstart.md](./quickstart.md) mục 4.

### Tests for User Story 1 ⚠️ (viết trước, phải thất bại)

- [X] T062 [P] [US1] Tạo `backend/xnk-common/src/main/resources/authz/permission-matrix.yaml` (chuyển từ [contracts/permissions.md](./contracts/permissions.md) mục 1 đến 3) và `backend/xnk-common/src/test/java/vn/xnk/common/authz/PermissionMatrix.java` nạp ma trận
- [X] T063 [P] [US1] Tạo `backend/xnk-common/src/test/java/vn/xnk/common/authz/AuthorizationMatrixSupport.java`: với mỗi thao tác OpenAPI có `x-required-permission`, `x-scope`, `x-rule`, sinh 4 ca (được phép; thiếu quyền → 403; ngoài phạm vi → 404 hoặc 422; tự duyệt → 403)
- [X] T064 [P] [US1] Viết `backend/master-service/src/test/java/vn/xnk/master/MasterAuthorizationMatrixIT.java` và `MasterContractConformanceIT.java`
- [X] T065 [P] [US1] Viết `backend/master-service/src/test/java/vn/xnk/master/ScopeEnforcementIT.java` (người dùng kinh doanh HN chỉ thấy đối tác A, chi nhánh HN, USD và EUR; JPY hoặc đối tác B bị từ chối; gọi thẳng API duyệt trả 403)
- [X] T066 [P] [US1] Viết `backend/master-service/src/test/java/vn/xnk/master/PartnerRealmUserIT.java` (tài khoản realm đối tác bắt buộc có `partner_id`, chỉ role `DOI_TAC`, phạm vi đúng đối tác của mình)
- [ ] T067 [P] [US1] Viết `frontend/e2e/us1-access.spec.ts` (đăng nhập, menu ẩn theo quyền, đổi chi nhánh làm việc)

### Implementation for User Story 1

- [X] T068 [P] [US1] Tạo `backend/master-service/src/main/resources/db/migration/V1__identity.sql`: `user_account`, `role`, `permission`, `role_permission`, `user_role`, `user_scope`, `user_limit`. Trích [data-model.md](./data-model.md) `user_account.realm`, `user_account.partner_id`, `user_account.status`, `user_account.keycloak_sub`, `role.code`, `permission.code`, `user_scope.scope_type`, `user_scope.scope_value`, `user_limit.max_contract_value`
- [X] T069 [P] [US1] Tạo `backend/master-service/src/main/resources/db/migration/V2__catalog.sql`: `branch`, `partner`, `partner_contact`, `currency`, `hs_code`, `product`. Trích [data-model.md](./data-model.md) `branch.code`, `branch.timezone`, `partner.code`, `partner.type`, `partner.status`, `partner.tax_no_enc`, `partner.bank_account_enc`, `currency.scale`, `hs_code.code`, `product.sku`, `product.status`
- [X] T070 [P] [US1] Tạo thực thể và repository danh tính: `M/identity/UserAccount.java`, `Role.java`, `Permission.java`, `UserScope.java`, `UserLimit.java` và các `*Repository.java` (ràng buộc theo T068)
- [X] T071 [P] [US1] Tạo thực thể và repository danh mục: `M/partner/Partner.java`, `PartnerContact.java`, `M/branch/Branch.java`, `M/catalog/Product.java`, `HsCode.java`, `Currency.java` và các `*Repository.java` (ràng buộc theo T069)
- [X] T072 [US1] Tạo `M/partner/ColumnEncryptor.java` (AES-GCM, khóa từ biến môi trường) cho `partner.tax_no_enc`, `partner.bank_account_enc` theo [data-model.md](./data-model.md); phản hồi che giá trị (`****1234`) với người không có `partner:manage` (FR-032)
- [X] T073 [US1] Tạo `M/identity/UserService.java`: tạo người dùng (quy tắc `user_account.partner_id` theo realm), gán role, gán phạm vi và hạn mức, vô hiệu hóa; chỉ role `DOI_TAC` cho realm đối tác; phát `user.scope_changed` qua `OutboxWriter` (FR-002, FR-003)
- [X] T074 [US1] Tạo `M/identity/KeycloakAdminClient.java`: tạo tài khoản đúng realm và gửi email đặt mật khẩu, backend không lưu mật khẩu (FR-001)
- [X] T075 [US1] Tạo `M/identity/AccessContextService.java` và `InternalAccessContextController.java` cho `GET /internal/users/{sub}/access-context` (token dịch vụ, không mở ra ngoài Nginx)
- [X] T076 [P] [US1] Tạo `M/identity/UserController.java`, `RoleController.java`, `MeController.java` theo [master-service.yaml](./contracts/openapi/master-service.yaml) (`/users`, `/roles`, `/permissions`, `/me`)
- [X] T077 [P] [US1] Tạo `M/branch/BranchController.java`, `M/partner/PartnerController.java`, `M/catalog/ProductController.java`, `HsCodeController.java`, `CurrencyController.java` theo [master-service.yaml](./contracts/openapi/master-service.yaml); phát `partner.changed`, `branch.changed`, `product.changed`
- [X] T078 [US1] Gắn `@Audited` cho thay đổi người dùng, role, phạm vi, đối tác, sản phẩm: sửa `M/identity/UserService.java`, `M/partner/PartnerController.java`, `M/catalog/ProductController.java` và `M/branch/BranchController.java` (FR-030)
- [X] T079 [US1] Tạo dữ liệu mẫu: `backend/master-service/src/main/resources/db/seed/V100__roles_permissions.sql` sinh từ `permission-matrix.yaml`, và `M/seed/SeedRunner.java` (profile `seed`: chi nhánh HN và HCM, đối tác A và B, đồng tiền VND, USD, EUR, JPY, người dùng mẫu ở cả hai realm, mật khẩu ngẫu nhiên ghi vào `deploy/.env.local`)
- [X] T080 [P] [US1] Tạo `FN/app.config.ts`, `FN/app.routes.ts`, `FN/auth/login-callback.component.ts` nối xác thực và khung ứng dụng
- [X] T081 [P] [US1] Tạo `FN/admin/users/user-list.component.ts`, `user-form.component.ts`, `user-scope-editor.component.ts`
- [X] T082 [P] [US1] Tạo `FN/catalog/partners/partner-list.component.ts`, `partner-form.component.ts`, `FN/catalog/products/product-list.component.ts`, `product-form.component.ts`, `FN/catalog/branches/branch-list.component.ts`
- [X] T083 [US1] Trích chuỗi i18n cho màn hình US1 vào `frontend/projects/fe-noibo/src/locale/messages.vi.xlf` và `messages.en.xlf`
- [ ] T084 [US1] Chạy kịch bản US1 ở [quickstart.md](./quickstart.md) mục 4 và sửa lệch

**Checkpoint**: US1 chạy độc lập. Xác thực, phạm vi, danh mục nền và kiểm toán cơ bản hoạt động.

---

## Phase 4: User Story 2 - Hợp đồng và đơn hàng nhập, xuất (Priority: P1)

**Goal**: Lập hợp đồng ngoại thương (Incoterms, đồng tiền), đơn nhập và xuất gắn hợp đồng; hợp đồng vượt ngưỡng cần Giám đốc XNK duyệt.

**Independent Test**: Tạo hợp đồng, tạo và duyệt đơn nhập, đơn xuất; kiểm riêng ca vượt ngưỡng. Kịch bản US2 ở [quickstart.md](./quickstart.md).

### Tests for User Story 2 ⚠️

- [X] T085 [P] [US2] Viết `backend/trade-service/src/test/java/vn/xnk/trade/contract/ContractStateMachineTest.java` (mọi chuyển hợp lệ, chuyển sai trả `INVALID_STATE_TRANSITION`, sửa hợp đồng đã duyệt đưa về `PENDING_APPROVAL`)
- [X] T086 [P] [US2] Viết `backend/trade-service/src/test/java/vn/xnk/trade/order/OrderStateMachineTest.java`
- [X] T087 [P] [US2] Viết `backend/trade-service/src/test/java/vn/xnk/trade/contract/ApprovalPolicyTest.java` (ngưỡng lưu tại thời điểm nộp, `APPROVAL_ROLE_REQUIRED`, vượt `user_limit` trả `SCOPE_VALUE_LIMIT_EXCEEDED`)
- [X] T088 [P] [US2] Viết `backend/trade-service/src/test/java/vn/xnk/trade/order/OrderLineCalculatorTest.java` (tính `line_total` và làm tròn theo đồng tiền)
- [X] T089 [P] [US2] Viết `backend/trade-service/src/test/java/vn/xnk/trade/TradeAuthorizationMatrixIT.java` và `TradeContractConformanceIT.java`
- [X] T090 [P] [US2] Viết `backend/trade-service/src/test/java/vn/xnk/trade/order/OrderIdempotencyIT.java` (gửi trùng `Idempotency-Key` chỉ tạo một đơn)
- [X] T091 [P] [US2] Viết `backend/trade-service/src/test/java/vn/xnk/trade/order/OrderEventsIT.java` (outbox đẩy `order.approved` lên Kafka, payload khớp schema)
- [ ] T092 [P] [US2] Viết `frontend/e2e/us2-contract-order.spec.ts`

### Implementation for User Story 2

- [X] T093 [P] [US2] Tạo `backend/master-service/src/main/resources/db/migration/V3__approval_threshold.sql`, `M/threshold/ApprovalThreshold.java`, `ApprovalThresholdRepository.java`, `ApprovalThresholdController.java` theo `/approval-thresholds`; trích [data-model.md](./data-model.md) `approval_threshold.amount`, `approval_threshold.effective_from`
- [X] T094 [P] [US2] Tạo `backend/trade-service/src/main/resources/db/migration/V1__contract_order.sql`: `contract`, `contract_approval`, `trade_order`, `order_line`, `ref_partner`, `ref_branch`, `ref_product`. Trích [data-model.md](./data-model.md) `contract.no`, `contract.incoterm`, `contract.direction`, `contract.total_value`, `contract.valid_to`, `contract.status`, `contract_approval.threshold_snapshot`, `trade_order.no`, `trade_order.status`, `order_line.quantity`, `order_line.unit_price`, `order_line.line_total`, `order_line.hs_code`
- [X] T095 [P] [US2] Tạo `T/contract/Contract.java`, `ContractApproval.java`, `ContractRepository.java` (ràng buộc theo T094)
- [X] T096 [P] [US2] Tạo `T/order/TradeOrder.java`, `OrderLine.java`, `TradeOrderRepository.java`; đơn kế thừa `trade_order.partner_id`, `trade_order.branch_id`, `trade_order.currency`, `trade_order.direction` từ hợp đồng và không được khác (theo [data-model.md](./data-model.md))
- [X] T097 [P] [US2] Tạo `T/ref/RefPartner.java`, `RefBranch.java`, `RefProduct.java` và `T/ref/RefConsumers.java` (tiêu thụ `partner.changed`, `branch.changed`, `product.changed`)
- [X] T098 [US2] Tạo `T/contract/ContractStateMachine.java` và `ApprovalPolicy.java` (tra ngưỡng từ master với circuit breaker, lưu `contract_approval.threshold_snapshot`, đặt `contract_approval.required_role` theo [data-model.md](./data-model.md) khi vượt ngưỡng) (FR-007)
- [X] T099 [US2] Tạo `T/contract/ContractService.java`: tạo, sửa, nộp, duyệt, từ chối, hủy, đóng; ép phạm vi và `user_limit` (`SCOPE_CURRENCY_DENIED`, `SCOPE_PARTNER_DENIED`, `SCOPE_VALUE_LIMIT_EXCEEDED`); phát `contract.approved`; `@Audited` (FR-006, FR-007)
- [X] T100 [US2] Tạo `T/order/OrderStateMachine.java`, `OrderLineCalculator.java`, `OrderService.java`: chỉ tạo đơn khi hợp đồng `APPROVED` và còn hiệu lực, phát `order.created`, `order.approved` (kèm `lines[]`), `order.cancelled` (FR-008)
- [X] T101 [US2] Tạo `T/contract/ContractController.java` và `T/order/OrderController.java` theo [trade-service.yaml](./contracts/openapi/trade-service.yaml) (phân trang cursor, bộ lọc, ETag và `If-Match`, `Idempotency-Key`)
- [X] T102 [P] [US2] Thêm ngưỡng mẫu `backend/master-service/src/main/resources/db/seed/V101__thresholds.sql` (USD từ 100.000 cần Giám đốc XNK)
- [X] T103 [P] [US2] Tạo `FN/trade/contracts/contract-list.component.ts`, `contract-form.component.ts`, `contract-detail.component.ts` (duyệt, từ chối, cảnh báo cần Giám đốc)
- [X] T104 [P] [US2] Tạo `FN/trade/orders/order-list.component.ts`, `order-form.component.ts` (soạn dòng hàng), `order-detail.component.ts`
- [X] T105 [US2] Tạo `FN/dashboard/approval-inbox.component.ts` (hợp đồng và đơn chờ duyệt theo vai trò)
- [X] T106 [US2] Trích chuỗi i18n cho màn hình US2 vào `messages.vi.xlf` và `messages.en.xlf` của `fe-noibo`
- [ ] T107 [US2] Chạy kịch bản US2 ở [quickstart.md](./quickstart.md) và sửa lệch

**Checkpoint**: US1 và US2 cùng chạy: lập và duyệt hợp đồng, đơn hàng trong phạm vi.

---

## Phase 5: User Story 3 - Lập và duyệt chứng từ (Priority: P1)

**Goal**: Lập và nộp chứng từ kèm tệp; người khác có quyền duyệt hoặc từ chối; người lập và người nộp không tự duyệt. Tệp được quét mã độc trước khi cho nộp.

**Independent Test**: A lập và nộp; A thử duyệt bị từ chối; B duyệt thành công; lịch sử đầy đủ; mọi lượt xem và tải có bản ghi truy cập. Kịch bản US3 ở [quickstart.md](./quickstart.md).

> Phụ thuộc dữ liệu: chứng từ cần bản sao đơn hàng (`order.approved` từ US2). Test độc lập có thể nạp `ref_order` bằng dữ liệu mẫu.

### Tests for User Story 3 ⚠️

- [X] T108 [P] [US3] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/document/DocumentStateMachineTest.java`
- [X] T109 [P] [US3] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/document/SelfApprovalIT.java` (người lập và người nộp bị `SELF_APPROVAL_FORBIDDEN`, kể cả khi bỏ qua tầng service thì ràng buộc `CHECK` của cột `document.approved_by` vẫn chặn)
- [X] T110 [P] [US3] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/document/FileValidatorTest.java` (kiểm theo nội dung, tệp `.exe` đổi đuôi `.pdf` trả 415, quá 20 MB trả 413)
- [ ] T111 [P] [US3] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/scan/ScanFlowIT.java` (tệp thử EICAR thành `INFECTED`; chỉ nộp được khi mọi tệp `CLEAN`)
- [X] T112 [P] [US3] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/document/DocumentAccessAuditIT.java` (xem, tải, cấp URL đều tạo bản ghi `ACCESS`)
- [X] T113 [P] [US3] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/LogisticsAuthorizationMatrixIT.java` và `LogisticsContractConformanceIT.java`
- [ ] T114 [P] [US3] Viết `frontend/e2e/us3-documents.spec.ts`

### Implementation for User Story 3

- [X] T115 [P] [US3] Tạo `backend/logistics-service/src/main/resources/db/migration/V1__documents.sql`: `document`, `document_file`, `document_status_history`, `ref_order`, `ref_partner`, `ref_branch`, `ref_product`. Trích [data-model.md](./data-model.md) `document.type`, `document.status`, `document.approved_by`, `document.current_version`, `document_file.size_bytes`, `document_file.content_type`, `document_file.scan_status`, `document_file.sha256`
- [X] T116 [P] [US3] Tạo `L/document/Document.java`, `DocumentFile.java`, `DocumentStatusHistory.java` và các `*Repository.java` (ràng buộc theo T115; `document_status_history` chỉ thêm, không sửa)
- [X] T117 [P] [US3] Tạo `L/ref/RefOrder.java`, `RefPartner.java`, `RefBranch.java`, `RefProduct.java` và `L/ref/RefConsumers.java` (tiêu thụ `order.approved`, `order.cancelled`, `partner.changed`, `branch.changed`, `product.changed`)
- [X] T118 [US3] Tạo `L/document/DocumentStateMachine.java` và `SelfApprovalGuard.java` (người duyệt khác `document.created_by` và `document.submitted_by`, FR-012)
- [X] T119 [P] [US3] Tạo `L/storage/ObjectStorageClient.java` và `StorageConfig.java` (MinIO: ghi, cấp URL ký trước hiệu lực 60 giây) (R18)
- [X] T120 [P] [US3] Tạo `L/document/FileValidator.java` (magic bytes, loại PDF, XLSX, ảnh, tối đa 20 MB theo `document_file.size_bytes` và `document_file.content_type` của [data-model.md](./data-model.md))
- [X] T121 [US3] Tạo `L/scan/ClamAvClient.java` (clamd INSTREAM) và `L/scan/ScanService.java` (`PENDING` sang `CLEAN` hoặc `INFECTED`, cách ly tệp nhiễm) (R19, FR-014)
- [X] T122 [US3] Tạo `L/document/DocumentService.java`: tạo, sửa, tải tệp (lưu `sha256`), nộp, duyệt, từ chối, tăng phiên bản khi nộp lại, ghi lịch sử trạng thái đủ người, lý do, thời điểm (FR-013), phát `document.submitted`, `document.approved`, `document.rejected`, phát `audit.entry` loại `ACCESS` khi xem hoặc tải (FR-011 đến FR-015, FR-031)
- [X] T123 [US3] Tạo `L/document/DocumentController.java` theo [logistics-service.yaml](./contracts/openapi/logistics-service.yaml) phần `/documents` (gồm `/files`, `/download-url`, `/history`); tài khoản đối tác chỉ thấy chứng từ của mình và trả `404` với chứng từ khác
- [X] T124 [P] [US3] Tạo `FN/documents/document-list.component.ts`, `document-form.component.ts` (tải tệp, hiển thị trạng thái quét), `document-detail.component.ts` (dùng `status-timeline`)
- [X] T125 [P] [US3] Tạo `FN/documents/document-approval.component.ts` (duyệt hoặc từ chối kèm lý do; ẩn nút duyệt với người lập, backend vẫn là nơi chặn)
- [X] T126 [US3] Trích chuỗi i18n cho màn hình US3 vào `messages.vi.xlf` và `messages.en.xlf` của `fe-noibo`
- [ ] T127 [US3] Chạy kịch bản US3 ở [quickstart.md](./quickstart.md) và sửa lệch

**Checkpoint**: Cả ba story P1 chạy. Đây là phạm vi bản phát hành dùng được đầu tiên.

---

## Phase 6: User Story 4 - Lô hàng và kho theo chi nhánh (Priority: P2)

**Goal**: Theo dõi lô hàng (container, vận đơn, trạng thái giao nhận) từ đơn đã duyệt; ghi nhập, xuất, tồn kho theo chi nhánh.

**Independent Test**: Tạo lô hàng từ đơn đã duyệt, đi qua các trạng thái, nhập kho một chi nhánh và kiểm tồn; chi nhánh khác không thấy. Kịch bản US4 ở [quickstart.md](./quickstart.md).

### Tests for User Story 4 ⚠️

- [X] T128 [P] [US4] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/shipment/ShipmentStateMachineTest.java` (chỉ đi tiến theo thứ tự, hủy được trước `IN_TRANSIT`)
- [X] T129 [P] [US4] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/warehouse/StockBalanceIT.java` (movement và balance cùng transaction, xuất vượt tồn bị `INSUFFICIENT_STOCK`, đồng thời nhiều giao dịch không làm âm tồn)
- [X] T130 [P] [US4] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/warehouse/WarehouseScopeIT.java` (thủ kho HN mở kho HCM theo id trả 404)
- [X] T131 [P] [US4] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/shipment/ContainerUniquenessTest.java`
- [X] T132 [P] [US4] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/shipment/ShipmentEventsIT.java` (phát `shipment.status_changed`, payload khớp schema)
- [ ] T133 [P] [US4] Viết `frontend/e2e/us4-shipments-stock.spec.ts`

### Implementation for User Story 4

- [X] T134 [P] [US4] Tạo `backend/logistics-service/src/main/resources/db/migration/V2__shipments_warehouse.sql`: `shipment`, `container`, `shipment_status_history`, `warehouse`, `stock_movement`, `stock_balance`. Trích [data-model.md](./data-model.md) `shipment.mode`, `shipment.status`, `container.container_no`, `warehouse.branch_id`, `stock_movement.type`, `stock_movement.quantity`, `stock_balance.quantity`
- [X] T135 [P] [US4] Tạo `L/shipment/Shipment.java`, `Container.java`, `ShipmentStatusHistory.java` và `*Repository.java` (ràng buộc theo T134)
- [X] T136 [P] [US4] Tạo `L/warehouse/Warehouse.java`, `StockMovement.java`, `StockBalance.java` và `*Repository.java`
- [X] T137 [US4] Tạo `L/shipment/ShipmentStateMachine.java` và `ShipmentService.java`: tạo từ đơn đã duyệt, quản lý container, chuyển trạng thái, ghi lịch sử, phát `shipment.status_changed` (FR-016)
- [X] T138 [US4] Tạo `L/warehouse/StockService.java`: ghi movement và cập nhật balance cùng transaction; nhập kho chỉ cho lô hàng đã `ARRIVED` trở đi và kho cùng chi nhánh với lô hàng (FR-017)
- [X] T139 [US4] Tạo `L/shipment/ShipmentController.java`, `L/warehouse/WarehouseController.java`, `L/warehouse/StockController.java` theo [logistics-service.yaml](./contracts/openapi/logistics-service.yaml) phần `/shipments`, `/warehouses`, `/stock-movements`, `/stock-balances`
- [X] T140 [US4] Tạo `T/order/ShipmentStatusConsumer.java` trong trade-service: chuyển đơn sang `IN_FULFILLMENT` và `COMPLETED` khi nhận `shipment.status_changed`
- [X] T141 [P] [US4] Tạo `FN/logistics/shipments/shipment-list.component.ts`, `shipment-detail.component.ts` (container, dòng thời gian trạng thái)
- [X] T142 [P] [US4] Tạo `FN/logistics/warehouse/stock-list.component.ts`, `stock-movement-form.component.ts`
- [X] T143 [US4] Trích chuỗi i18n cho màn hình US4 vào `messages.vi.xlf` và `messages.en.xlf` của `fe-noibo`
- [ ] T144 [US4] Chạy kịch bản US4 ở [quickstart.md](./quickstart.md) và sửa lệch

**Checkpoint**: Vòng đời hàng hóa từ đơn đến kho hoạt động.

---

## Phase 7: User Story 5 - Công nợ đa tiền tệ và tính thuế (Priority: P2)

**Goal**: Công nợ phải thu và phải trả theo từng đồng tiền quy đổi theo tỷ giá ngày giao dịch; tính thuế nhập khẩu và VAT theo biểu thuế có ngày hiệu lực; đối chiếu thanh toán.

**Independent Test**: Nhập tỷ giá hai ngày, ghi hai giao dịch và kiểm quy đổi đúng ngày; đổi biểu thuế có ngày hiệu lực và kiểm thuế đúng ngày. Kịch bản US5 ở [quickstart.md](./quickstart.md).

> Phụ thuộc dữ liệu: công nợ tạo từ `order.approved` (US2); chốt thuế cần `shipment.status_changed` (US4). Test độc lập có thể phát sự kiện mẫu.

### Tests for User Story 5 ⚠️

- [X] T145 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/rate/ExchangeRateLookupTest.java` (đúng ngày, tỷ giá mang sang `is_carried_over` khi nguồn lỗi)
- [X] T146 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/ledger/CurrencyConversionTest.java` (làm tròn `HALF_UP` khi ghi sổ, lưu `rate_id`)
- [X] T147 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/tax/TaxEngineTest.java` (biểu thuế theo ngày hiệu lực, thuế nhập khẩu rồi VAT tính trên giá trị đã cộng thuế nhập khẩu, ngày biên)
- [X] T148 [P] [US5] Viết `backend/master-service/src/test/java/vn/xnk/master/tax/TaxRateOverlapIT.java` (ràng buộc loại trừ chặn khoảng ngày chồng lấn)
- [X] T149 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/ledger/PaymentAllocationIT.java` (`OPEN` sang `PARTIAL` sang `SETTLED`, tổng phân bổ không vượt số tiền thanh toán)
- [X] T150 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/batch/RevaluationJobIT.java` (ghi chênh lệch có truy vết, chạy đồng thời lần hai trả 409, chạy lại từ điểm dừng)
- [X] T151 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/ledger/FinanceConsumersIT.java` (`order.approved` tạo công nợ và thuế `ESTIMATE`; `CUSTOMS_CLEARANCE` chốt `FINAL`; sự kiện trùng không xử lý hai lần)
- [X] T152 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/recon/ReconciliationImportIT.java`
- [X] T153 [P] [US5] Viết `backend/finance-service/src/test/java/vn/xnk/finance/FinanceAuthorizationMatrixIT.java` và `FinanceContractConformanceIT.java`
- [ ] T154 [P] [US5] Viết `frontend/e2e/us5-finance.spec.ts`

### Implementation for User Story 5

- [X] T155 [P] [US5] Tạo `backend/master-service/src/main/resources/db/migration/V4__tax_rate.sql` (ràng buộc loại trừ khoảng ngày), `M/tax/TaxRate.java`, `TaxRateRepository.java`, `TaxRateService.java`, `TaxRateController.java` (`/tax-rates`, `/tax-rates/lookup`, phát `tax_rate.changed`). Trích [data-model.md](./data-model.md) `tax_rate.rate`, `tax_rate.effective_from`, `tax_rate.effective_to`, `tax_rate.tax_type`
- [X] T156 [P] [US5] Tạo `backend/finance-service/src/main/resources/db/migration/V1__finance.sql`: `exchange_rate`, `account_item`, `payment`, `payment_allocation`, `reconciliation_file`, `revaluation_entry`, `tax_calculation`, `ref_order`, `ref_partner`, `ref_tax_rate`. Trích [data-model.md](./data-model.md) `exchange_rate.rate_to_base`, `exchange_rate.source`, `account_item.kind`, `account_item.outstanding_amount`, `account_item.status`, `account_item.rate_id`, `payment.amount`, `payment.method`, `payment_allocation.amount`, `tax_calculation.stage`, `tax_calculation.tax_rate_id`
- [X] T157 [P] [US5] Tạo `F/rate/ExchangeRate.java`, `ExchangeRateRepository.java`, `ExchangeRateProvider.java` (giao diện nhà cung cấp), `ManualRateProvider.java`, `CsvRateProvider.java` (R13)
- [X] T158 [P] [US5] Tạo `F/ledger/AccountItem.java`, `Payment.java`, `PaymentAllocation.java`, `RevaluationEntry.java` và `*Repository.java` (ràng buộc theo T156)
- [X] T159 [P] [US5] Tạo `F/tax/TaxCalculation.java`, `TaxCalculationRepository.java`, `F/ref/RefTaxRate.java`, `RefOrder.java`, `RefPartner.java`, `RefConsumers.java` (tiêu thụ `tax_rate.changed`, `partner.changed`)
- [X] T160 [US5] Tạo `F/rate/ExchangeRateService.java`: tra theo ngày, nhập tay, mang sang khi nguồn lỗi (đặt `exchange_rate.is_carried_over` theo [data-model.md](./data-model.md)), phát `exchange_rate.updated`, cảnh báo khi quá hạn cập nhật (FR-019, FR-020)
- [X] T161 [US5] Tạo `F/tax/TaxEngine.java` và `TaxService.java`: tra biểu theo ngày, ước tính khi duyệt đơn và chốt khi thông quan, lưu `tax_calculation.tax_rate_id`; cấu hình `tax.effective-date-basis` (mặc định ngày thông quan, theo [research.md](./research.md) R14) (FR-021)
- [X] T162 [US5] Tạo `F/ledger/LedgerService.java`: tạo công nợ AR hoặc AP khi đơn duyệt, quy đổi theo tỷ giá ngày giao dịch, ghi thanh toán và phân bổ, phát `payment.received` (FR-018, FR-019, FR-022)
- [X] T163 [US5] Tạo `F/ledger/OrderApprovedConsumer.java` và `F/ledger/ShipmentStatusConsumer.java` (idempotent; chốt thuế khi `CUSTOMS_CLEARANCE`)
- [X] T164 [US5] Tạo `F/batch/ExchangeRateSyncJob.java`, `ArApRevaluationJob.java`, `FinanceJobSpecs.java` (thay cho `JobConfig`) (chạy lại từ điểm dừng, ShedLock, ghi lỗi theo bản ghi, ghi `revaluation_entry`) (FR-023, FR-037). Không tạo `TaxTableRefreshJob`: biểu thuế nhập qua `/tax-rates` (master-service) và đồng bộ bằng sự kiện `tax_rate.changed` (R13, R14)
- [X] T165 [US5] Tạo `F/recon/ReconciliationService.java`: khớp dòng tệp đối soát với công nợ và tạo thanh toán `RECON_FILE` (FR-022)
- [X] T166 [US5] Tạo `F/rate/ExchangeRateController.java`, `F/ledger/AccountItemController.java`, `PaymentController.java`, `F/tax/TaxController.java`, `F/recon/ReconciliationController.java`, `F/batch/RevaluationController.java` theo [finance-service.yaml](./contracts/openapi/finance-service.yaml)
- [X] T167 [P] [US5] Tạo `FN/finance/rates/rate-list.component.ts`, `rate-form.component.ts`, `rate-csv-import.component.ts`
- [X] T168 [P] [US5] Tạo `FN/finance/ledger/account-item-list.component.ts`, `account-item-detail.component.ts`, `payment-form.component.ts`, `reconciliation-upload.component.ts`
- [X] T169 [P] [US5] Tạo `FN/finance/tax/tax-rate-admin.component.ts`, `order-tax-panel.component.ts`
- [X] T170 [US5] Trích chuỗi i18n cho màn hình US5 vào `messages.vi.xlf` và `messages.en.xlf` của `fe-noibo`
- [ ] T171 [US5] Chạy kịch bản US5 ở [quickstart.md](./quickstart.md) và sửa lệch

**Checkpoint**: Công nợ đa tiền tệ và thuế hoạt động, truy vết được tỷ giá và biểu thuế.

---

## Phase 8: User Story 6 - Cổng đối tác nước ngoài (Priority: P2)

**Goal**: Đối tác đăng nhập cổng riêng bằng tiếng Anh để xem đơn và tải chứng từ của chính họ.

**Independent Test**: Hai tài khoản đối tác khác nhau; mỗi bên chỉ thấy dữ liệu của mình và không vào được phần nội bộ. Kịch bản US6 ở [quickstart.md](./quickstart.md).

> Cổng đối tác dùng lại các endpoint hiện có (không có endpoint riêng); quyền và phạm vi giới hạn dữ liệu ([contracts/README.md](./contracts/README.md)).

### Tests for User Story 6 ⚠️

- [X] T172 [P] [US6] Viết `backend/trade-service/src/test/java/vn/xnk/trade/PartnerIsolationIT.java` (đối tác A mở đơn của B trả 404 không lộ sự tồn tại; gọi API ghi nội bộ trả 403, FR-025)
- [X] T173 [P] [US6] Viết `backend/logistics-service/src/test/java/vn/xnk/logistics/PartnerIsolationIT.java` (chứng từ và lô hàng)
- [X] T174 [P] [US6] Viết `backend/finance-service/src/test/java/vn/xnk/finance/PartnerIsolationIT.java` (token đối tác gọi `/payments` không thấy dữ liệu ngoài phạm vi)
- [X] T175 [P] [US6] Viết `backend/xnk-common/src/test/java/vn/xnk/common/ratelimit/PartnerQuotaIT.java` (hạn mức ngày theo đối tác, trả 429)
- [ ] T176 [P] [US6] Viết `frontend/e2e/us6-partner-portal.spec.ts`

### Implementation for User Story 6

- [X] T177 [US6] Tạo `FD/app.config.ts`, `FD/app.routes.ts`, `FD/auth/partner-auth.config.ts` (realm `xnk-partner`, mặc định tiếng Anh, FR-024)
- [X] T178 [P] [US6] Tạo `FD/orders/partner-order-list.component.ts`, `partner-order-detail.component.ts`
- [X] T179 [P] [US6] Tạo `FD/documents/partner-document-list.component.ts`, `partner-document-download.component.ts`
- [X] T180 [P] [US6] Tạo `FD/layout/partner-layout.component.ts` (route, điều hướng và đăng nhập riêng, không có chức năng quản trị)
- [X] T181 [US6] Tạo `C/ratelimit/PartnerQuotaResolver.java`, bổ sung nhóm hạn mức đối tác vào `backend/xnk-common/src/main/resources/rate-limits.yml` và khối `server` đối tác trong `deploy/nginx/nginx.conf` (FR-034)
- [X] T182 [US6] Tạo `M/identity/PartnerAccountService.java`: tạo tài khoản cổng cho đối tác trong realm `xnk-partner` với phạm vi bằng đúng `user_account.partner_id`, gửi email mời qua Keycloak (theo [data-model.md](./data-model.md) `user_account.partner_id`)
- [X] T183 [US6] Trích chuỗi i18n cổng đối tác vào `frontend/projects/fe-doitac/src/locale/messages.en.xlf` và `messages.vi.xlf`
- [ ] T184 [US6] Chạy kịch bản US6 ở [quickstart.md](./quickstart.md) và sửa lệch

**Checkpoint**: Cổng đối tác cô lập dữ liệu đúng phạm vi.

---

## Phase 9: User Story 7 - Nhập hàng loạt, tìm kiếm, thông báo và báo cáo (Priority: P3)

**Goal**: Nhập đơn hàng loạt từ XLSX (báo lỗi theo dòng), tìm kiếm trong phạm vi, thông báo thời gian thực và email, xuất báo cáo lớn chạy nền, bảng điều khiển theo vai trò.

**Independent Test**: Nhập tệp 5.000 dòng lẫn dòng lỗi; tìm một chứng từ; từ chối một chứng từ và kiểm thông báo; xuất báo cáo lớn. Kịch bản US7 ở [quickstart.md](./quickstart.md).

### Tests for User Story 7 ⚠️

- [X] T185 [P] [US7] Viết `backend/trade-service/src/test/java/vn/xnk/trade/importer/OrderImportJobIT.java` (5.000 dòng với khoảng 50 dòng lỗi hoàn tất dưới 5 phút; dừng giữa chừng rồi chạy lại từ điểm dừng, không tạo trùng)
- [X] T186 [P] [US7] Viết `backend/trade-service/src/test/java/vn/xnk/trade/importer/OrderImportDuplicateTest.java` (nhập cùng tệp hai lần không tạo đơn trùng)
- [X] T187 [P] [US7] Viết `backend/platform-service/src/test/java/vn/xnk/platform/notification/NotificationFlowIT.java` (`document.rejected` sinh thông báo giao diện và email trong 1 phút, không tạo trùng theo `notification.event_id`)
- [X] T188 [P] [US7] Viết `backend/platform-service/src/test/java/vn/xnk/platform/search/SearchScopeIT.java` (kết quả luôn nằm trong phạm vi; đối tác chỉ thấy của mình)
- [X] T189 [P] [US7] Viết `backend/platform-service/src/test/java/vn/xnk/platform/report/ReportJobIT.java` (giới hạn số job đồng thời trả 429, tải chỉ khi `DONE`)
- [X] T190 [P] [US7] Viết `backend/platform-service/src/test/java/vn/xnk/platform/search/ReindexIT.java` (dựng lại chỉ mục từ PostgreSQL)
- [X] T191 [P] [US7] Viết `backend/platform-service/src/test/java/vn/xnk/platform/PlatformAuthorizationMatrixIT.java` và `PlatformContractConformanceIT.java`
- [ ] T192 [P] [US7] Viết `frontend/e2e/us7-import-search-notify.spec.ts`

### Implementation for User Story 7

- [X] T193 [P] [US7] Tạo `backend/trade-service/src/main/resources/db/migration/V2__order_import.sql` (`order_import_job`, `order_import_error`)
- [X] T194 [US7] Tạo `T/importer/OrderImportJobConfig.java` (Spring Batch: đọc XLSX, kiểm từng dòng, bỏ qua và ghi lỗi theo dòng), `OrderImportService.java`, `OrderImportController.java` theo `/order-imports` trong [trade-service.yaml](./contracts/openapi/trade-service.yaml) (FR-009)
- [X] T195 [P] [US7] Tạo `backend/platform-service/src/main/resources/db/migration/V2__notifications_reports.sql`: `notification`, `notification_preference`, `report_job`, `search_index_state`. Trích [data-model.md](./data-model.md) `notification.event_id`, `report_job.status`
- [X] T196 [P] [US7] Tạo `P/notification/Notification.java`, `NotificationPreference.java`, `P/report/ReportJob.java`, `P/search/SearchIndexState.java` và `*Repository.java`
- [X] T197 [US7] Tạo `P/notification/NotificationConsumer.java` (sự kiện nghiệp vụ thành thông báo theo vai trò và phạm vi; thông báo cho đối tác chỉ gồm sự kiện của đối tác đó) và `EmailSender.java` (SMTP, mẫu theo ngôn ngữ) (FR-027)
- [X] T198 [US7] Tạo `P/notification/WebSocketConfig.java` và `NotificationPublisher.java` (STOMP, xác thực JWT lúc kết nối, Redis pub/sub giữa các instance) (R22)
- [X] T199 [US7] Tạo `P/notification/NotificationController.java` theo `/notifications`, `/notifications/{id}/read`, `/notifications/read-all`, `/notification-preferences`
- [X] T200 [US7] Tạo `P/search/OpenSearchConfig.java`, `IndexMappings.java`, `SearchIndexConsumer.java`, `SearchService.java` (luôn thêm bộ lọc phạm vi từ `AccessContext`), `SearchController.java` theo `/search` (FR-026, R16)
- [X] T201 [US7] Tạo `P/search/ReindexJob.java` và `ReindexController.java` (job `reindex-opensearch`, không chạy trùng đồng thời)
- [X] T202 [US7] Tạo `P/report/ReportJobService.java`, `ReportExportJob.java` (xuất XLSX dạng luồng lên MinIO), `ReportController.java` theo `/report-jobs`, giới hạn số job đồng thời mỗi người dùng (FR-028, FR-034)
- [X] T203 [US7] Tạo `P/dashboard/DashboardService.java` và `DashboardController.java` theo `/dashboards/summary` (số liệu theo vai trò, lọc theo phạm vi) (FR-029)
- [X] T204 [P] [US7] Tạo `FN/notifications/notification-bell.component.ts` và `notification.service.ts` (STOMP, tự nối lại và gọi `GET /notifications?unread=true` để bù thông báo lỡ)
- [X] T205 [P] [US7] Tạo `FN/search/global-search.component.ts` và `search-results.component.ts`
- [X] T206 [P] [US7] Tạo `FN/trade/orders/order-import.component.ts` (tải tệp, tiến độ, bảng lỗi theo dòng)
- [X] T207 [P] [US7] Tạo `FN/reports/report-center.component.ts` và `FN/dashboard/role-dashboard.component.ts` (khác nhau theo vai trò)
- [X] T208 [US7] Trích chuỗi i18n cho màn hình US7 vào `messages.vi.xlf` và `messages.en.xlf` của `fe-noibo`
- [ ] T209 [US7] Chạy kịch bản US7 ở [quickstart.md](./quickstart.md) và sửa lệch

**Checkpoint**: Tất cả user story hoạt động độc lập.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Quan sát, sao lưu, bảo mật, hiệu năng, tài liệu (cột mốc M8)

- [X] T210 [P] Tạo `deploy/docker-compose.observability.yml`, `deploy/prometheus/prometheus.yml`, `deploy/loki/loki-config.yml`, `deploy/alloy/config.alloy` (Prometheus, Grafana, Loki, thu log có `traceId`)
- [X] T211 [P] Tạo dashboard Grafana `deploy/grafana/dashboards/service-health.json`, `orders-documents.json`, `batch-jobs.json`, `kafka-lag.json`, `auth-failures.json` và luật cảnh báo `deploy/grafana/alerts/xnk-alerts.yml` (lag Kafka, job batch lỗi, tỷ giá không cập nhật, đăng nhập thất bại tăng)
- [ ] T212 [P] Tạo kịch bản sao lưu và khôi phục `deploy/backup/pg-backup.sh`, `deploy/backup/restore-drill.sh`, `deploy/backup/minio-mirror.sh` và `deploy/postgres/postgresql.conf` (lưu trữ WAL), chạy thử khôi phục vào cơ sở dữ liệu trống (FR-038, R31)
- [X] T213 Tạo `M/partner/PartnerAnonymizationJob.java`, endpoint `POST /partners/{id}/anonymize`, và test `backend/master-service/src/test/java/vn/xnk/master/partner/PartnerAnonymizationIT.java`: ẩn `partner_contact` và dữ liệu cá nhân, không xóa chứng từ kế toán đã ghi sổ (FR-033)
- [X] T214 [P] Tạo `C/security/SecurityHeadersConfig.java`, cấu hình CORS theo đúng origin của hai frontend, `deploy/nginx/security-headers.conf` (HSTS, CSP, `X-Content-Type-Options`, `Referrer-Policy`) và test `backend/xnk-common/src/test/java/vn/xnk/common/security/SecurityHeadersIT.java`
- [X] T215 [P] Tạo `tests/perf/list-and-search.k6.js` và `tests/perf/generate-orders-xlsx.mjs` kiểm SC-004 và SC-005 (danh sách và tìm kiếm, nhập 5.000 dòng)
- [X] T216 [P] Tạo `frontend/scripts/check-i18n.mjs` (mọi khóa có cả `vi` và `en`) và nối vào `.github/workflows/ci.yml` (FR-036)
- [X] T217 [P] Tạo `.github/workflows/security.yml` (OWASP Dependency-Check, `npm audit`, chặn khi có lỗ hổng mức cao trở lên) (R29)
- [X] T218 [P] Viết `docs/architecture.md` và `docs/runbook.md` (xử lý topic `*.dlt`, dựng lại chỉ mục, chạy lại job, khôi phục) và `deploy/README.md` (biến môi trường, bí mật không commit)
- [ ] T219 Rà soát mã trùng lặp, tên gọi và Javadoc của lớp công khai trong `backend/xnk-common/src/main/java/vn/xnk/common/` và 5 service, chạy lint `frontend/`, ghi các điểm đã dọn vào `docs/cleanup-notes.md`
- [ ] T220 Chạy toàn bộ [quickstart.md](./quickstart.md) mục 4 và mục 5, ghi kết quả vào `specs/001-xnk-trade-management/validation-report.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: bắt đầu ngay. T009 chờ T008 (Node đã nâng).
- **Foundational (Phase 2)**: chờ Setup; **chặn mọi user story**.
- **User Stories (Phase 3 đến 9)**: đều chờ Foundational. Làm song song nếu đủ người, hoặc tuần tự theo ưu tiên P1, P2, P3.
- **Polish (Phase 10)**: chờ các story cần có.

### User Story Dependencies

- **US1 (P1)**: sau Foundational, không phụ thuộc story khác. Mọi story còn lại **dùng** danh mục và phạm vi của US1.
- **US2 (P1)**: sau Foundational; cần danh mục và phạm vi của US1 (người dùng, đối tác, sản phẩm).
- **US3 (P1)**: sau Foundational; cần `order.approved` của US2, hoặc dữ liệu `ref_order` nạp sẵn để test độc lập.
- **US4 (P2)**: cần đơn đã duyệt (US2). Không bắt buộc US3.
- **US5 (P2)**: cần `order.approved` (US2); chốt thuế cần `shipment.status_changed` (US4). Có thể làm song song với US4 nếu dùng sự kiện mẫu.
- **US6 (P2)**: cần dữ liệu để xem (US2, US3), và phạm vi đối tác của US1. Làm sau US3.
- **US7 (P3)**: nhập hàng loạt cần US2; thông báo và tìm kiếm tiêu thụ sự kiện của US2 đến US5; có thể làm sớm hơn nếu chỉ kiểm bằng sự kiện mẫu.

### Within Each User Story

- Test viết trước và phải thất bại.
- Migration, rồi thực thể, rồi service, rồi controller, rồi frontend.
- Hoàn tất story, chạy kịch bản [quickstart.md](./quickstart.md) tương ứng, rồi mới sang story tiếp.

### Parallel Opportunities

- Setup: T002 đến T007, T010, T011, T013 đến T016 song song.
- Foundational: nhóm thư viện (T017 đến T022, T029 đến T036), nhóm kiểm thử (T037 đến T043), cấu hình service (T044 đến T048), Keycloak (T053, T054) và khung frontend (T056 đến T061) song song theo nhóm.
- Mỗi story: mọi test `[P]`; các migration và thực thể khác tệp; các màn hình frontend khác tệp.
- Sau Foundational: US1 làm trước; US2 có thể bắt đầu khi master có danh mục tối thiểu; US4 và US5 song song được.

---

## Parallel Example: User Story 1

```bash
# Test US1 cùng lúc:
Task: "T064 MasterAuthorizationMatrixIT, MasterContractConformanceIT"
Task: "T065 ScopeEnforcementIT"
Task: "T066 PartnerRealmUserIT"
Task: "T067 frontend/e2e/us1-access.spec.ts"

# Migration và thực thể US1 cùng lúc:
Task: "T068 V1__identity.sql"
Task: "T069 V2__catalog.sql"
Task: "T070 entity danh tính"
Task: "T071 entity danh mục"
```

## Parallel Example: User Story 5

```bash
# Tính toán thuần (không phụ thuộc hạ tầng) cùng lúc:
Task: "T145 ExchangeRateLookupTest"
Task: "T146 CurrencyConversionTest"
Task: "T147 TaxEngineTest"

# Màn hình tài chính cùng lúc:
Task: "T167 rate-list, rate-form, rate-csv-import"
Task: "T168 account-item, payment-form, reconciliation-upload"
Task: "T169 tax-rate-admin, order-tax-panel"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Hoàn tất Phase 1 (Setup) và Phase 2 (Foundational).
2. Hoàn tất Phase 3 (US1).
3. **DỪNG và kiểm chứng**: chạy ma trận test phân quyền và kịch bản US1 ([quickstart.md](./quickstart.md)).
4. US1 chỉ chứng minh nền tảng (đăng nhập, phạm vi, danh mục, kiểm toán). **Bản phát hành dùng được đầu tiên là cả ba story P1 (US1, US2, US3)**, vì chỉ lúc đó mới có nghiệp vụ hợp đồng, đơn hàng và chứng từ.

### Incremental Delivery

1. Setup và Foundational: nền tảng sẵn sàng.
2. US1: kiểm chứng, có thể demo quản trị người dùng và phạm vi.
3. US2 rồi US3: kiểm chứng, phát hành bản P1 đầu tiên.
4. US4, US5, US6: mỗi story thêm giá trị, không phá story trước.
5. US7 rồi Polish.

### Parallel Team Strategy

1. Cả đội làm Setup và Foundational.
2. Sau đó: người A làm US1 rồi US2; người B làm hạ tầng quan sát (T210, T211) và khung frontend; khi US2 phát sự kiện thì chia US3, US4, US5.
3. Chạy `/speckit-analyze` trước khi bắt đầu implement để kiểm tính nhất quán giữa spec, plan và tasks.

---

## Notes

- `[P]` = khác tệp và không phụ thuộc task chưa xong.
- Nhãn `[USn]` ánh xạ về user story trong [spec.md](./spec.md); phase Setup, Foundational và Polish không có nhãn.
- Mỗi story hoàn thành và kiểm thử được độc lập (trừ phụ thuộc dữ liệu đã nêu).
- Kiểm tra test thất bại trước khi cài đặt; commit sau mỗi task hoặc nhóm task liên quan.
- Các lệnh trong [quickstart.md](./quickstart.md) là mục tiêu, chỉ chạy được sau khi các task tương ứng xong.
- Tránh: task mơ hồ, hai task cùng sửa một tệp, phụ thuộc chéo story làm mất tính độc lập.
