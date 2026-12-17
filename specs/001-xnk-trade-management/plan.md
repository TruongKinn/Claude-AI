# Implementation Plan: Hệ thống quản lý xuất nhập khẩu đa chi nhánh (XNK)

**Branch**: `001-xnk-trade-management` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Xây một hệ thống web đa chi nhánh để quản lý toàn bộ giao dịch ngoại thương (hợp đồng, đơn hàng, chứng từ, lô hàng, kho, công nợ đa tiền tệ, thuế) cho người dùng nội bộ, kèm cổng riêng cho đối tác nước ngoài (spec: 7 user story, 38 FR).

Cách tiếp cận kỹ thuật (đã chốt ở tài liệu thiết kế, bổ sung bởi [research.md](./research.md)): **5 service Spring Boot** chia theo nhóm nghiệp vụ, mỗi service một schema PostgreSQL riêng, đồng bộ qua REST nội bộ và sự kiện Kafka (Transactional Outbox); **2 frontend Angular** dùng chung workspace; Keycloak cấp JWT; phân quyền role + permission + phạm vi do backend thực thi; OpenSearch cho tìm kiếm; MinIO cho tệp chứng từ; Spring Batch cho các job nền. Hợp đồng giao tiếp (OpenAPI, sự kiện, ma trận quyền) viết trước trong [contracts/](./contracts/).

## Technical Context

**Language/Version**: Backend Java 21 LTS (tối thiểu 17) với Spring Boot 4.1.x. Frontend TypeScript 6 với Angular 22.x. Node.js 22 LTS ≥ 22.22.3 (máy hiện có 22.18.0, cần nâng).

**Primary Dependencies**: Spring Security (OAuth2 Resource Server), Spring Data JPA, Spring Batch, Spring Kafka, Spring WebSocket (STOMP), Resilience4j, Bucket4j, ShedLock, Flyway, springdoc-openapi, Micrometer và OpenTelemetry. Frontend: ng-zorro-antd 22.x, OpenAPI Generator (`typescript-angular`), Angular i18n.

**Storage**: PostgreSQL 19 (một cụm, schema riêng cho mỗi service, Flyway migration); Redis (cache, bộ đếm rate limit, pub/sub); OpenSearch (tìm kiếm, dựng lại được); MinIO (tệp chứng từ và báo cáo); Kafka (sự kiện).

**Testing**: JUnit 5 với Testcontainers (PostgreSQL, Kafka, Redis, OpenSearch, MinIO, Keycloak); ma trận test phân quyền sinh từ [contracts/permissions.md](./contracts/permissions.md); ArchUnit cho ranh giới module; test hợp đồng sự kiện (JSON Schema) và OpenAPI; Vitest cho Angular; Playwright cho 3 luồng chính.

**Target Platform**: Linux container. Phát triển bằng Docker Compose trên Windows 11. Sản xuất chưa chốt (máy cá nhân, VPS hay đám mây); plan giữ mọi cấu hình qua biến môi trường để chuyển nền tảng được.

**Project Type**: Ứng dụng web nhiều service: 5 backend service, 2 frontend, hạ tầng chạy bằng Docker Compose.

**Performance Goals**: Danh sách và tìm kiếm có phân trang phản hồi dưới 1 giây cho 95% yêu cầu; thao tác nghiệp vụ thường dưới 0,5 giây cho 95% yêu cầu; nhập tệp 5.000 dòng dưới 5 phút; thông báo tới người dùng trong 1 phút (SC-004, SC-005, SC-010). Các mục tiêu hiệu năng là đề xuất ban đầu, chờ bạn xác nhận.

**Constraints**: Thuế và tỷ giá có ngày hiệu lực, lưu để truy vết; tiền dùng số thập phân chính xác; phạm vi quyền thực thi ở backend, không chỉ ở giao diện; không đọc chéo schema giữa các service; mật khẩu và MFA do Keycloak giữ; bí mật không nằm trong mã nguồn; RPO 24 giờ và RTO 4 giờ (đề xuất).

**Scale/Scope**: Giả định lập kế hoạch (cần xác nhận): tối đa 10 chi nhánh, 200 người dùng nội bộ, 100 tài khoản đối tác, 50 người dùng đồng thời, khoảng 2.000 đơn mỗi tháng, khoảng 50 GB tệp mỗi năm. Khoảng 5 nhóm màn hình nội bộ theo vai trò cộng cổng đối tác.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Tình trạng constitution**: [.specify/memory/constitution.md](../../.specify/memory/constitution.md) **vẫn là template chưa điền** (còn nguyên `[PROJECT_NAME]`, `[PRINCIPLE_1_NAME]`...). Do đó **chưa có nguyên tắc nào được phê chuẩn để làm gate bắt buộc**, và không có vi phạm để báo lỗi. Đề xuất chạy `/speckit-constitution` trước khi `/speckit-implement`.

Trong khi chờ, plan tự áp các **gate tạm** rút từ spec và tài liệu thiết kế. Đây không phải nguyên tắc đã phê chuẩn, chỉ để plan có chuẩn tự kiểm:

| Gate tạm | Nguồn | Trước nghiên cứu | Sau thiết kế |
|----------|-------|------------------|--------------|
| G1. Quyền và phạm vi thực thi ở backend cho mọi truy vấn | FR-004 | Đạt (thiết kế đã chốt) | Đạt: `AccessContext` bắt buộc ở repository, ArchUnit chặn đường vòng (R8) |
| G2. Người lập không tự duyệt, kiểm ở tầng service | FR-012 | Đạt | Đạt: kiểm trong service và ràng buộc `CHECK` (R9) |
| G3. Tiền không dùng số thực dấu phẩy động | FR-018 | Đạt | Đạt: `BigDecimal` và `NUMERIC` (R12) |
| G4. Mỗi service chỉ ghi schema của mình | Thiết kế mục 6 | Đạt | Đạt: bản sao tối thiểu qua sự kiện (R15) |
| G5. Test-first cho logic quyền, thuế, tỷ giá, máy trạng thái | Chất lượng | Đạt | Đạt (R27) |
| G6. Độ phức tạp phải có lý do | Tính đơn giản | **Cần giải trình** | Giải trình ở Complexity Tracking |

Kết luận: không có gate nào bị vi phạm. Một gate (G6) đòi giải trình, nêu bên dưới.

## Project Structure

### Documentation (this feature)

```text
specs/001-xnk-trade-management/
├── plan.md              # File này (/speckit-plan)
├── research.md          # Phase 0: quyết định kỹ thuật
├── data-model.md        # Phase 1: thực thể, quan hệ, máy trạng thái
├── quickstart.md        # Phase 1: kịch bản kiểm chứng đầu cuối
├── contracts/           # Phase 1: hợp đồng giao tiếp
│   ├── README.md
│   ├── api-conventions.md
│   ├── events.md
│   ├── permissions.md
│   └── openapi/
│       ├── common.yaml
│       ├── master-service.yaml
│       ├── trade-service.yaml
│       ├── logistics-service.yaml
│       ├── finance-service.yaml
│       └── platform-service.yaml
├── checklists/
│   └── requirements.md  # Kiểm tra chất lượng spec
└── tasks.md             # Phase 2 (/speckit-tasks, chưa tạo)
```

### Source Code (repository root)

Repo hiện chưa có mã nguồn. Cấu trúc đích:

```text
backend/
├── pom.xml                         # parent, quản lý phiên bản (BOM)
├── xnk-common/                     # thư viện dùng chung: bảo mật, AccessContext, Problem Details,
│                                   # outbox, idempotency, rate limit, audit.entry
├── master-service/                 # identity, partner, catalog, tax
│   └── src/{main,test}/java/vn/xnk/master/<module>/{api,domain,infra}
├── trade-service/                  # contract, order, order-import
├── logistics-service/              # document, shipment, warehouse
├── finance-service/                # finance (công nợ, tỷ giá, thuế, đối chiếu)
└── platform-service/               # notification, audit, reporting, search

frontend/
├── angular.json
└── projects/
    ├── fe-noibo/                   # ứng dụng nội bộ
    ├── fe-doitac/                  # cổng đối tác
    ├── shared-ui/                  # component dùng chung
    └── api-client/                 # client sinh từ OpenAPI (không sửa tay)
frontend/e2e/                       # kịch bản Playwright cho các luồng chính

deploy/
├── docker-compose.yml              # PostgreSQL, Redis, Kafka, OpenSearch, MinIO, Keycloak, ClamAV,
│                                   # Prometheus, Grafana, Loki, Nginx, MailHog
├── nginx/                          # định tuyến, TLS, rate limit, WebSocket
├── keycloak/                       # export realm xnk-internal và xnk-partner
├── backup/                         # kịch bản sao lưu và khôi phục (FR-038)
├── prometheus/ grafana/ loki/      # cấu hình và dashboard dạng mã

.github/workflows/                  # build, test, quét phụ thuộc
```

Mỗi service tổ chức theo **gói theo module** (`vn.xnk.<service>.<module>`), mỗi module có `api` (controller, DTO), `domain` (thực thể, quy tắc, máy trạng thái), `infra` (repository, client, consumer). Service không import mã của service khác; chia sẻ chỉ qua `xnk-common` và hợp đồng trong `contracts/`.

**Structure Decision**: Ứng dụng web nhiều service theo tài liệu thiết kế: một repo, `backend/` là Maven đa module, `frontend/` là một Angular workspace, `deploy/` giữ hạ tầng dạng mã. Không dùng mẫu "single project" vì spec yêu cầu cổng đối tác tách biệt và tài liệu thiết kế đã chốt 5 service.

## Delivery Milestones

Bám lộ trình của tài liệu thiết kế (mục 14) và tách theo user story để `/speckit-tasks` chia việc. Mỗi cột mốc kết thúc bằng bản chạy được và có kiểm thử.

| Cột mốc | Nội dung | User story | FR chính |
|---------|----------|-----------|----------|
| M0. Khung dự án | Nâng Node, cài JDK 21, repo đa module, docker-compose nền, CI, `xnk-common` (bảo mật, Problem Details, outbox) | (nền) | FR-004, FR-010, FR-034, FR-035, FR-037 |
| M1. Truy cập và phạm vi | Keycloak hai realm, role/permission/phạm vi, chi nhánh, đối tác, sản phẩm, mã HS, audit cơ bản, ma trận test quyền | US1 | FR-001 đến FR-005, FR-030, FR-032 |
| M2. Hợp đồng và đơn hàng | Hợp đồng, ngưỡng duyệt, đơn nhập và xuất, `fe-noibo` khung và các màn hình tương ứng | US2 | FR-006 đến FR-008, FR-010 |
| M3. Chứng từ | Chứng từ, tệp trên MinIO, quét mã độc, luồng lập và duyệt, nhật ký truy cập | US3 | FR-011 đến FR-015, FR-031 |
| M4. Lô hàng và kho | Lô hàng, container, kho theo chi nhánh, tồn kho | US4 | FR-016, FR-017 |
| M5. Sự kiện, thông báo, tìm kiếm, nhập hàng loạt | Relay outbox, consumer idempotent, thông báo realtime và email, OpenSearch, `order-import`, `report-export` | US7 | FR-009, FR-026 đến FR-029 |
| M6. Tài chính | Tỷ giá, công nợ, thuế, đối chiếu thanh toán, job tính lại | US5 | FR-018 đến FR-023 |
| M7. Cổng đối tác | `fe-doitac`, realm đối tác, giới hạn dữ liệu và rate limit theo đối tác | US6 | FR-024, FR-025, FR-034 |
| M8. Hoàn thiện | Dashboard theo vai trò, Grafana, sao lưu và thử khôi phục, i18n, hiệu năng, xóa dữ liệu cá nhân | (xuyên suốt) | FR-029, FR-033, FR-036, FR-038 |

Lưu ý thứ tự: sự kiện Kafka (M5) cần có từ M2 để thông báo và công nợ hoạt động; plan đặt relay outbox ở `xnk-common` (M0) và chỉ **bật nghiệp vụ tiêu thụ** ở M5, nên M2 đến M4 phát sự kiện được mà chưa cần consumer đầy đủ.

## Complexity Tracking

> Gate G6 yêu cầu giải trình độ phức tạp. Các mục dưới đây là phần phức tạp so với một ứng dụng nguyên khối, và lý do giữ.

| Phần phức tạp | Vì sao cần | Phương án đơn giản hơn bị loại vì |
|---------------|------------|----------------------------------|
| 5 service backend cộng 2 frontend | Tài liệu thiết kế (mục 6, 17) đã chốt, tách theo nhóm nghiệp vụ để giảm số service từ 14 xuống 5 | Một ứng dụng nguyên khối dạng module (modular monolith) vận hành đơn giản hơn nhiều với đội nhỏ và quy mô giả định ở R30. **Đây là phương án bạn nên cân nhắc lại**; plan giữ 5 service vì thiết kế đã chốt, nhưng ranh giới gói theo module cho phép gộp lại nếu cần |
| Kafka với Transactional Outbox | Thiết kế giai đoạn 1 đã chốt có Kafka; outbox ngăn mất sự kiện khi lỗi giữa chừng | Gọi REST đồng bộ giữa service tạo ràng buộc thời gian chạy và mất sự kiện khi một service lỗi |
| OpenSearch | Thiết kế giai đoạn 1 đã chốt; FR-026 cần tìm kiếm toàn văn nhiều tiêu chí | Tìm kiếm bằng PostgreSQL full-text đủ ở quy mô R30, nhưng thiết kế đã chốt OpenSearch; chỉ mục dựng lại được nên rủi ro thấp |
| Hai realm Keycloak | Tách danh tính đối tác khỏi nhân viên (R6) | Một realm đơn giản hơn nhưng dùng chung chính sách và nhật ký quản trị |
| Cache phân quyền kèm xóa theo sự kiện | Phạm vi nằm ở master, mọi service cần đọc (R7) | Gọi master ở mỗi yêu cầu làm master thành điểm nghẽn |
