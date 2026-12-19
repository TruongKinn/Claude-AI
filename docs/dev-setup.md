# Cài đặt môi trường phát triển XNK

Tài liệu này liệt kê các công cụ cần có trên máy Windows 11 để phát triển hệ thống XNK. Nguồn yêu cầu: [research.md](../specs/001-xnk-trade-management/research.md) R1 và R2, [plan.md](../specs/001-xnk-trade-management/plan.md) mục Technical Context.

Kiểm tra nhanh toàn bộ điều kiện bằng script:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\check-prereqs.ps1
```

Script thoát với mã 0 khi các kiểm tra bắt buộc đạt, mã 1 khi có lỗi.

## Bảng yêu cầu

| Công cụ | Yêu cầu tối thiểu | Lý do |
|---------|-------------------|-------|
| Node.js | 22.22.3, hoặc 24.15.0, hoặc 26.0.0 trở lên | ng-zorro-antd 22 yêu cầu mức này. Angular 22 cần Node 22.12 nhưng không đủ cho ng-zorro. |
| npm | đi kèm Node | |
| JDK | 21 LTS | Mục tiêu của plan.md. Spring Boot 4.1 chạy được trên 17, nhưng dự án chuẩn hóa trên 21. |
| Docker Desktop | bản mới, Compose v2, daemon đang chạy | Testcontainers và môi trường cục bộ (PostgreSQL, Kafka, OpenSearch, Keycloak, MinIO, ClamAV) |
| Bộ nhớ cho Docker | tối thiểu 8 GB | Các container chạy đồng thời tiêu tốn nhiều RAM |

Maven không cần cài riêng. Dự án dùng `backend\mvnw.cmd` (Maven Wrapper).

## Node.js và chuyển phiên bản

Dự án dùng **fnm** để quản lý nhiều phiên bản Node. Cài bằng winget:

```powershell
winget install --id Schniz.fnm --silent --accept-package-agreements --accept-source-agreements
```

Cài và đặt mặc định một phiên bản:

```powershell
fnm install 22.24.0
fnm default 22.24.0
```

Chuyển phiên bản trong một terminal:

```powershell
fnm use 24
```

Node hệ thống nên được cập nhật lên phiên bản đủ yêu cầu bằng winget, vì một số tiến trình chỉ thấy PATH của hệ thống:

```powershell
winget upgrade --id OpenJS.NodeJS.22 --silent --accept-package-agreements --accept-source-agreements
```

Lệnh này yêu cầu quyền admin. Windows sẽ hiện hộp thoại UAC.

## JDK 21

```powershell
winget install --id EclipseAdoptium.Temurin.21.JDK --silent --accept-package-agreements --accept-source-agreements --scope machine
```

Sau khi cài, kiểm tra `JAVA_HOME` trỏ vào thư mục JDK 21 (không phải JRE hay JDK 17):

```powershell
[Environment]::GetEnvironmentVariable('JAVA_HOME', 'Machine')
```

Nếu không đúng, đặt lại `JAVA_HOME` trong System Environment Variables, rồi mở terminal mới.

## Docker Desktop

1. Cài Docker Desktop từ trang chủ hoặc winget (`Docker.DockerDesktop`).
2. Mở Docker Desktop và đợi trạng thái **Running**.
3. Vào **Settings → Resources** và đặt bộ nhớ tối thiểu 8 GB.
4. Kiểm tra:

```powershell
docker version
docker compose version
```

Nếu `docker version` báo lỗi `dockerDesktopLinuxEngine`, daemon chưa chạy. Mở Docker Desktop và thử lại.

## Kiểm tra cuối

```powershell
powershell -ExecutionPolicy Bypass -File scripts\check-prereqs.ps1
```

Kết quả mong đợi: Node, Java, JAVA_HOME, Maven wrapper và Docker đều báo `OK`. Docker chỉ đạt khi daemon đang chạy.

## Chạy các service

Hướng dẫn đầy đủ (biến môi trường của từng service, bootstrap Keycloak, lỗi thường gặp) nằm trong [README.md](../README.md#khởi-động-nhanh), mục Khởi động nhanh. Tóm tắt thứ tự:

1. Tạo `deploy\.env` từ `deploy\.env.example`, rồi chạy `docker compose -f deploy\docker-compose.yml up -d`.
2. Khi Keycloak `healthy`, chạy `node deploy\keycloak\bootstrap-service-clients.mjs` với biến từ `deploy\.env`.
3. Trong `backend`, đóng gói và chạy từng service bằng `java -jar`, bắt đầu với master-service (cổng 8081). Lệnh `spring-boot:run` từ thư mục gốc backend không chạy được.
4. Trong `frontend`, chạy `npx ng serve fe-noibo --port 4200`. Đăng nhập thật cần `https://noibo.localhost` qua Nginx có TLS, xem README.

## Xử lý sự cố

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|-------------|------------------------|------------|
| `node -v` vẫn ra phiên bản cũ | PATH của hệ thống đứng trước PATH người dùng | Chạy `winget upgrade` ở trên, rồi mở terminal mới |
| `java -version` ra 17 | Terminal cũ còn giữ biến môi trường cũ | Mở terminal mới hoặc khởi động lại IDE |
| Docker báo `dockerDesktopLinuxEngine` | Docker Desktop chưa chạy | Mở Docker Desktop, đợi Running |
| Container OpenSearch hoặc Kafka tự thoát | Thiếu RAM | Tăng bộ nhớ Docker lên tối thiểu 8 GB |
| Thao tác ghi (POST, PATCH, DELETE) từ `http://localhost:4200` trả `Invalid CORS request`, còn GET vẫn chạy | Origin của frontend không nằm trong `xnk.cors.allowed-origins`. Từ nay `application.yml` của 5 service đã mặc định cho `localhost:4200` và `4201`, nên lỗi này chỉ còn khi chạy bản đóng gói cũ hoặc đã ghi đè biến | Đóng gói lại và chạy lại service. Muốn đổi danh sách thì đặt `XNK_CORS_ALLOWED_ORIGINS` (phân tách bằng dấu phẩy, không dùng `*`) |
| Service dừng khi khởi động, Flyway báo `Detected resolved migration not applied` | Migration mới của service có số phiên bản nhỏ hơn `V1000` của `xnk-common` (đã nằm trong DB) | Đặt số phiên bản lớn hơn `V1000` (ví dụ `V1001__...`). Xóa file migration cũ còn sót trong `target\classes\db\migration` rồi đóng gói lại |
| Màn hình báo không tải được dữ liệu, log DB có `permission denied for table` | Migration tạo bảng mới nhưng thiếu `GRANT` cho role `xnk_<service>` | Thêm `GRANT` trong migration mới, theo mẫu khối `DO $$ ... pg_roles ... $$` của `V1__audit_log.sql` |
