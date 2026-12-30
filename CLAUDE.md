# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# XNK – Hệ thống quản lý xuất nhập khẩu đa chi nhánh

Monorepo: backend Spring Boot đa module (Java 21, Maven) + frontend Angular 22 (ng-zorro, Vitest, Playwright).
Chi tiết: `README.md`, `specs/` (đặc tả theo user story), `docs/`.

## Cấu trúc
- `backend/` – parent Maven: `xnk-common`, `master-service`, `trade-service`, `logistics-service`, `finance-service`, `platform-service`
- `frontend/` – `projects/` gồm hai app `fe-noibo` (nhân viên), `fe-doitac` (đối tác) và hai thư viện `shared-ui`, `api-client`; `e2e/`, `e2e-vai-tro/` (Playwright)
- `deploy/`, `scripts/`, `tests/` – triển khai và kiểm thử ngoài
- `cv-match/` – ứng dụng độc lập (backend, frontend, ML riêng), không dùng chung code hay hạ tầng với XNK; xem `cv-match/README.md`

## Kiến trúc cần biết trước khi sửa
- **Mỗi service một schema và role PostgreSQL riêng**, không đọc chéo. Dữ liệu của service khác nằm ở bảng bản sao `ref_*`, cập nhật qua Kafka.
- **Sự kiện:** nghiệp vụ và `outbox_event` ghi cùng transaction, relay đẩy lên topic `xnk.<service>.v1`; consumer dùng `IdempotentEventHandler` để chống trùng. Thêm hoặc đổi sự kiện thì sửa `contracts/events.md` và JSON Schema ở `xnk-common/src/main/resources/events/`. Muốn có thông báo thì thêm cả quy tắc người nhận và mẫu vi/en ở `platform-service` (`NotificationConsumer`, `NotificationTemplates`).
- **Phân quyền:** JWT chỉ có `sub` và role. Quyền và phạm vi (chi nhánh, đối tác, đồng tiền) lấy từ master-service qua `AccessContext`, đệm Redis. Endpoint gắn `@RequiresPermission`; truy vấn theo người dùng đi qua `ScopedRepository`, ngoài phạm vi trả 404. Quyền mới phải thêm ở `contracts/permissions.md`, seed SQL của master (`db/seed`) và route, menu frontend.
- **Contract là nguồn:** OpenAPI ở `specs/001-xnk-trade-management/contracts/openapi/`. `projects/api-client` sinh từ đó; các test `*ContractConformanceIT` và `*AuthorizationMatrixIT` đối chiếu với backend.
- **Cột tiền được mã hóa** (AES-GCM, `MoneyAmountConverter`, kiểu `varchar(256)`): không so sánh, cộng hay sắp xếp tiền trong SQL, phải làm trong Java.
- **Job định kỳ** khai báo bằng `JobSpec` (xnk-common), lịch lưu trong DB và sửa được ở màn quản trị; không thêm `@Scheduled` cho job nghiệp vụ.
- **Frontend:** màn hình gọi qua cổng dữ liệu có hai bản, API thật và fixture, chọn bằng `<meta name="xnk-data-source">`; thêm hàm thì cập nhật cả hai. `nav.ts` phải khớp quyền với `app.routes.ts`.

## Lệnh thường dùng
| Việc | Lệnh |
|---|---|
| Backend build + test (cần Docker) | `cd backend && ./mvnw verify` |
| Backend 1 test đơn vị (`*Test`) | `cd backend && ./mvnw -pl <module> -am test -Dtest=TenTest -Dsurefire.failIfNoSpecifiedTests=false` |
| Backend 1 test tích hợp (`*IT`, cần Docker) | `cd backend && ./mvnw -pl <module> -am verify -Dit.test=TenIT -Dtest=KhongChay -Dsurefire.failIfNoSpecifiedTests=false -Dfailsafe.failIfNoSpecifiedTests=false` |
| Quét CVE phụ thuộc | `cd backend && ./mvnw -Powasp verify` |
| Frontend dev | `cd frontend && npm start -- fe-noibo` (hoặc `fe-doitac`) |
| Frontend unit test | `cd frontend && npm run test:unit` |
| Frontend 1 test | `cd frontend && npx vitest run <đường dẫn spec>` |
| Frontend build | `cd frontend && npm run build -- <project>`; lần đầu theo thứ tự `api-client`, `shared-ui`, rồi app (app lấy thư viện từ `dist/`) |
| Frontend e2e (cần hệ thống đang chạy) | `cd frontend && npm run test:e2e`, theo vai trò: `npm run test:e2e:roles` |
| Sinh API client | `cd frontend && npm run generate:api-client` |
| Kiểm tra i18n | `cd frontend && node scripts/check-i18n.mjs` |

- Chạy hệ thống trên máy (biến môi trường, Keycloak, từng service): `README.md` mục Khởi động nhanh. Không dùng `spring-boot:run` kèm `-am`; đóng gói rồi `java -jar`. Kafka từ máy host là `localhost:29092`.
- Vitest chỉ nhận `*.spec.ts` trong `shared-ui` và `*.unit.spec.ts` trong hai app; đặt tên khác thì test không chạy.

## Quy trình làm việc
1. Đọc đặc tả liên quan trong `specs/` và code cùng module trước khi sửa.
2. Yêu cầu mơ hồ thì hỏi lại, không tự đoán nghiệp vụ xuất nhập khẩu.
3. Thay đổi nhỏ, đúng phạm vi. Không refactor ngoài yêu cầu.
4. Viết hoặc cập nhật test cùng thay đổi.
5. Trước khi báo xong: chạy build + test của phần đã sửa, báo rõ lệnh và kết quả.
6. Đổi API thì cập nhật cả backend lẫn client (`projects/api-client`, sinh lại bằng script).

## Không được làm
- Commit secret, `.env`, `*.pem`, `*.key`, `*.p12`, `*.jks`, `kubeconfig*`.
- Sửa migration Flyway đã commit (`db/migration/V*__*.sql`). Luôn tạo file V mới, số **lớn hơn 1000** và lớn hơn mọi V hiện có của service: `xnk-common` đã có `V1000`, số nhỏ hơn sẽ bị Flyway coi là sai thứ tự trên DB đã chạy.
- Tắt hoặc skip test/lint để qua CI.
- Commit, push, force push khi chưa được yêu cầu.
- Thêm dependency mới mà không nêu lý do.

## Roadmap (màn hình Quản trị > Tiến độ dự án)
- Kế hoạch ở `docs/roadmap.json`; sửa xong chạy `node scripts/roadmap.mjs push`.
- Trước khi làm: `node scripts/roadmap.mjs list`, chỉ làm việc thuộc đợt đang mở. Việc bị trả lại thì đọc lý do trong ngoặc.
- Bắt đầu: `set <mã> IN_PROGRESS --agent=<tên>`. Kẹt hoặc test lỗi 3 lần: `set <mã> BLOCKED "lý do"`.
- Xong: chạy build + test rồi `set <mã> REVIEW "lệnh đã chạy và kết quả"`. Sau đó dừng, chờ người duyệt.
- Mỗi việc trong `roadmap.json` ghi `services` và `criteria`. Lệnh `set` tự gửi danh sách file đang sửa, nên chạy `set` trước khi commit.
- Không tự gọi API duyệt (`/review`).
