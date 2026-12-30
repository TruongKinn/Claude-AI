# XNK – Hệ thống quản lý xuất nhập khẩu đa chi nhánh

Monorepo: backend Spring Boot đa module (Java 21, Maven) + frontend Angular 22 (ng-zorro, Vitest, Playwright).
Chi tiết: `README.md`, `specs/` (đặc tả theo user story), `docs/`.

## Cấu trúc
- `backend/` – parent Maven: `xnk-common`, `master-service`, `trade-service`, `logistics-service`, `finance-service`, `platform-service`
- `frontend/` – `src/` (app), `projects/` (api-client, shared-ui, fe-doitac, fe-noibo), `e2e/` (Playwright)
- `deploy/`, `scripts/`, `tests/` – triển khai và kiểm thử ngoài

## Lệnh thường dùng
| Việc | Lệnh |
|---|---|
| Backend build + test | `cd backend && ./mvnw verify` |
| Backend 1 test | `cd backend && ./mvnw -pl <module> test -Dtest=TenTest` |
| Quét CVE phụ thuộc | `cd backend && ./mvnw -Powasp verify` |
| Frontend dev | `cd frontend && npm start` |
| Frontend unit test | `cd frontend && npm run test:unit` |
| Frontend build | `cd frontend && npm run build` |
| Frontend e2e | `cd frontend && npm run test:e2e` |
| Sinh API client | `cd frontend && npm run generate:api-client` |
| Kiểm tra i18n | `cd frontend && node scripts/check-i18n.mjs` |

## Quy trình làm việc
1. Đọc đặc tả liên quan trong `specs/` và code cùng module trước khi sửa.
2. Yêu cầu mơ hồ thì hỏi lại, không tự đoán nghiệp vụ xuất nhập khẩu.
3. Thay đổi nhỏ, đúng phạm vi. Không refactor ngoài yêu cầu.
4. Viết hoặc cập nhật test cùng thay đổi.
5. Trước khi báo xong: chạy build + test của phần đã sửa, báo rõ lệnh và kết quả.
6. Đổi API thì cập nhật cả backend lẫn client (`projects/api-client`, sinh lại bằng script).

## Không được làm
- Commit secret, `.env`, `*.pem`, `*.key`, `*.p12`, `*.jks`, `kubeconfig*`.
- Sửa migration Flyway đã commit (`db/migration/V*__*.sql`). Luôn tạo file V mới.
- Tắt hoặc skip test/lint để qua CI.
- Commit, push, force push khi chưa được yêu cầu.
- Thêm dependency mới mà không nêu lý do.

## Roadmap (màn hình Quản trị > Tiến độ dự án)
- Kế hoạch ở `docs/roadmap.json`; sửa xong chạy `node scripts/roadmap.mjs push`.
- Trước khi làm: `node scripts/roadmap.mjs list`, chỉ làm việc thuộc đợt đang mở. Việc bị trả lại thì đọc lý do trong ngoặc.
- Bắt đầu: `set <mã> IN_PROGRESS --agent=<tên>`. Kẹt hoặc test lỗi 3 lần: `set <mã> BLOCKED "lý do"`.
- Xong: chạy build + test rồi `set <mã> REVIEW "lệnh đã chạy và kết quả"`. Sau đó dừng, chờ người duyệt.
- Không tự gọi API duyệt (`/review`).
