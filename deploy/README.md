# Triển khai hạ tầng XNK

Thư mục `deploy/` chứa cấu hình hạ tầng: `docker-compose.yml` cho môi trường phát triển, cấu hình Keycloak (hai realm), Nginx và script khởi tạo PostgreSQL. Kiến trúc các thành phần xem [docs/architecture.md](../docs/architecture.md). Thao tác vận hành xem [docs/runbook.md](../docs/runbook.md).

## Những gì đã có và chưa có

| Thành phần | Trạng thái |
|------------|-----------|
| PostgreSQL, Redis, Kafka, OpenSearch, MinIO, Keycloak, ClamAV, MailHog | Có trong `docker-compose.yml` |
| Keycloak realm `xnk-internal`, `xnk-partner` | Có, nạp khi khởi động (`--import-realm`) |
| Nginx | Có cấu hình `nginx/nginx.conf`, **chưa có trong compose** |
| Service Spring (master, trade, logistics, finance, platform) | Chưa có trong compose, chạy bằng Maven Wrapper (`backend/mvnw`) |
| Prometheus, Grafana, Loki | Chưa có |

Các thành phần chưa có ghi trong file compose có comment tương ứng.

## Biến môi trường

Mẫu nằm ở [`deploy/.env.example`](.env.example). Mọi giá trị trong mẫu là placeholder (`CHANGE_ME_*`). Compose đọc `deploy/.env` và dùng cú pháp `${VAR:?...}`: thiếu biến nào, compose báo lỗi ngay, không chạy với mật khẩu rỗng.

| Nhóm | Biến | Mô tả |
|------|------|-------|
| PostgreSQL | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Superuser của container. Dùng để quản trị, service không dùng. |
| PostgreSQL | `XNK_DB_PASSWORD_MASTER`, `_TRADE`, `_LOGISTICS`, `_FINANCE`, `_PLATFORM`, `_KEYCLOAK` | Mật khẩu role riêng của từng service (Keycloak dùng `_KEYCLOAK`). Chỉ có tác dụng khi volume trống (lần khởi tạo đầu). |
| Redis | `REDIS_PASSWORD`, `REDIS_PORT` | Mật khẩu Redis, không nằm trong dòng lệnh. |
| Kafka | `KAFKA_CLUSTER_ID` (tùy chọn), `KAFKA_PORT` | Để trống `KAFKA_CLUSTER_ID` sẽ dùng mã mặc định của dự án. |
| OpenSearch | `OPENSEARCH_PORT` | Chỉ phát triển, tắt plugin bảo mật. |
| MinIO | `MINIO_IMAGE`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_API_PORT`, `MINIO_CONSOLE_PORT` | `MINIO_IMAGE` phải là tag đã xác minh (xem mục dưới). |
| Keycloak | `KC_BOOTSTRAP_ADMIN_USERNAME`, `KC_BOOTSTRAP_ADMIN_PASSWORD`, `KEYCLOAK_PORT` | Tài khoản quản trị gốc, chỉ dùng cho lần đăng nhập đầu. Đổi mật khẩu sau khi đăng nhập. |
| ClamAV, MailHog | `CLAMAV_PORT`, `MAILHOG_SMTP_PORT`, `MAILHOG_UI_PORT` | Quét mã độc và SMTP thử nghiệm. |

Ứng dụng Spring đọc biến khác (ví dụ `SERVER_PORT`, `REDIS_PORT`, `CLAMAV_PORT`, cấu hình datasource và Kafka) qua `application.yml` của từng service, với giá trị mặc định cho môi trường phát triển. Khi triển khai, đặt các biến này qua môi trường của tiến trình, không đưa vào repo.

Tất cả cổng publish chỉ bind vào `127.0.0.1`. Muốn truy cập từ máy khác phải đi qua Nginx có TLS.

## Bí mật không được commit

- `deploy/.env`, `deploy/.env.local`, `.env.*` (trừ `.env.example`), `*.pem`, `*.key`, `*.p12`, `*.jks` đã nằm trong `.gitignore`. Không bỏ qua `.gitignore` bằng `git add -f`.
- `deploy/.env.example` chỉ chứa placeholder. CI chạy `docker compose config` với file mẫu này, nên mọi biến bắt buộc phải có trong mẫu.
- Mật khẩu thật đặt trong `deploy/.env` trên máy chạy, hoặc trong trình quản lý bí mật của môi trường triển khai.
- Khóa NVD (tùy chọn) cho quét OWASP và các token CI đặt trong GitHub Secrets, không nằm trong file.
- Nếu lỡ commit bí mật: thu hồi và đổi ngay ở hệ thống gốc (Keycloak, PostgreSQL, Redis...), rồi mới xử lý lịch sử git. Đổi mật khẩu là bắt buộc, xóa khỏi lịch sử chỉ là bước phụ.

## Khởi động stack phát triển

Yêu cầu: Docker Desktop đang chạy, Compose v2, bộ nhớ Docker tối thiểu 8 GB ([docs/dev-setup.md](../docs/dev-setup.md)).

1. Tạo file `.env` từ mẫu (PowerShell, từ thư mục gốc repo):

   ```powershell
   Copy-Item deploy\.env.example deploy\.env
   ```

2. Mở `deploy\.env` và thay mọi `CHANGE_ME_*` bằng giá trị thật. Đặt `MINIO_IMAGE` bằng một tag MinIO đã kiểm tra là pull được. Mẫu hiện để placeholder, nên compose sẽ báo lỗi cho đến khi được thay.

3. Kiểm tra cú pháp cấu hình trước khi chạy:

   ```powershell
   docker compose -f deploy\docker-compose.yml config --quiet
   ```

4. Khởi động toàn bộ hạ tầng và xem trạng thái:

   ```powershell
   docker compose -f deploy\docker-compose.yml up -d
   docker compose -f deploy\docker-compose.yml ps
   ```

   Khởi động một phần (ví dụ chỉ PostgreSQL và Redis):

   ```powershell
   docker compose -f deploy\docker-compose.yml up -d postgres redis
   ```

5. Đợi các container báo `healthy`. Keycloak và ClamAV có thời gian khởi động dài (ClamAV tải cơ sở dữ liệu chữ ký lần đầu).

6. Dừng stack, giữ dữ liệu:

   ```powershell
   docker compose -f deploy\docker-compose.yml down
   ```

   Thêm `-v` sẽ xóa cả volume dữ liệu. Chỉ dùng khi chắc chắn không cần dữ liệu.

## Địa chỉ sau khi khởi động

| Thành phần | Địa chỉ |
|------------|---------|
| PostgreSQL | `127.0.0.1:5432` (hoặc `POSTGRES_PORT`) |
| Redis | `127.0.0.1:6379` |
| Kafka (từ máy host) | `127.0.0.1:29092` |
| OpenSearch | `http://127.0.0.1:9200` |
| MinIO API / console | `http://127.0.0.1:9000` / `http://127.0.0.1:9001` |
| Keycloak | `http://127.0.0.1:8080` (hostname cấu hình là `auth.localhost`) |
| MailHog (xem thư) | `http://127.0.0.1:8025` |

Các service Spring chạy riêng bằng `backend\mvnw.cmd` (cổng 8081 đến 8085, xem [architecture.md](../docs/architecture.md)).

## Ghi chú

- Realm Keycloak được nạp từ `deploy/keycloak/*.json` khi khởi động. CI kiểm tra JSON hợp lệ.
- Keycloak dùng PostgreSQL (database `keycloak`, role `xnk_keycloak`), tạo bởi `postgres/init/02-keycloak.sql` khi volume PostgreSQL trống. Volume đã có sẵn thì chạy script đó thủ công (xem mục Keycloak trong báo cáo thay đổi).
- Sau khi Keycloak nạp realm lần đầu (hoặc dựng lại), chạy `node deploy/keycloak/bootstrap-service-clients.mjs` với biến từ `deploy/.env` (cần `KEYCLOAK_ADMIN_CLIENT_SECRET` và `SVC_INTERNAL_CLIENT_SECRET`). Script tạo client `xnk-master-admin` (realm master) và đặt secret cho `svc-internal`; thiếu bước này, master-service không đọc được quyền người dùng và nhiều màn hình báo lỗi tải. Chạy lại nhiều lần không gây hại.
- OpenSearch và MinIO trong file này dành cho phát triển. Triển khai thật cần bật bảo mật và cấu hình lưu trữ riêng.
