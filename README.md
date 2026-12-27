# XNK: Hệ thống quản lý xuất nhập khẩu đa chi nhánh

Một hệ thống duy nhất theo dõi giao dịch ngoại thương: hợp đồng, đơn hàng, chứng từ, lô hàng, kho, công nợ đa tiền tệ, thuế và tỷ giá. Nhân viên làm việc theo vai trò và phạm vi chi nhánh. Đối tác nước ngoài đăng nhập cổng riêng để xem đơn và tải chứng từ của mình.

Giao diện có README riêng: [docs/ui-overview.html](docs/ui-overview.html) (mở bằng trình duyệt).

## Mục lục

- [Kiến trúc tổng quan](#kiến-trúc-tổng-quan)
- [Các service backend](#các-service-backend)
- [Hạ tầng và công nghệ](#hạ-tầng-và-công-nghệ)
- [Đăng nhập và phân quyền](#đăng-nhập-và-phân-quyền)
- [Cấu trúc repo](#cấu-trúc-repo)
- [Khởi động nhanh](#khởi-động-nhanh)
- [Kiểm thử và CI](#kiểm-thử-và-ci)
- [Tài liệu liên quan](#tài-liệu-liên-quan)

## Kiến trúc tổng quan

```
 noibo.localhost (nhân viên)      doitac.localhost (đối tác)
        fe-noibo (Angular)              fe-doitac (Angular)
                 \                          /
                  +----- Nginx (TLS, limit_req, định tuyến) -----+
                          |                |                    |
                  /api/<service>/...  /api/platform/v1/ws   chặn /internal
                          |
   master :8081 | trade :8082 | logistics :8083 | finance :8084 | platform :8085
                          |
   PostgreSQL (schema theo service) · Redis · Kafka (KRaft) · OpenSearch · MinIO · ClamAV · SMTP
                          |
                    Keycloak (xnk-internal, xnk-partner)
```

- Mỗi service là một ứng dụng Spring Boot riêng, có schema PostgreSQL và role DB riêng. Quyền truy cập schema khác bị từ chối ở tầng cơ sở dữ liệu.
- Các service không đọc chéo schema. Bản sao dữ liệu tham chiếu (đối tác, chi nhánh, sản phẩm) được cập nhật qua sự kiện Kafka.
- Ghi nghiệp vụ và sự kiện outbox nằm trong cùng một transaction. Một bộ relay gửi outbox lên Kafka, consumer ghi `processed_event` để xử lý trùng an toàn.

Chi tiết: [docs/architecture.md](docs/architecture.md).

## Các service backend

| Service | Cổng | Schema | Trách nhiệm chính |
|---------|------|--------|-------------------|
| `master-service` | 8081 | `master` | Người dùng, role, phạm vi (nguồn duy nhất của phân quyền), đối tác, chi nhánh, sản phẩm, mã HS, biểu thuế có ngày hiệu lực |
| `trade-service` | 8082 | `trade` | Hợp đồng, Incoterms, đơn hàng nhập và xuất, nhập đơn từ XLSX |
| `logistics-service` | 8083 | `logistics` | Chứng từ có quy trình lập và duyệt (người lập và người duyệt tách biệt), lô hàng, container, kho theo chi nhánh, quét mã độc tệp |
| `finance-service` | 8084 | `finance` | Công nợ phải thu và phải trả, thuế ước tính, tỷ giá, đối chiếu thanh toán, đánh giá lại công nợ ngoại tệ |
| `platform-service` | 8085 | `platform` | Tìm kiếm (OpenSearch), thông báo realtime và email, nhật ký kiểm toán `audit_log`, dựng lại chỉ mục, trợ lý AI hỏi đáp chỉ đọc |
| `xnk-common` | (thư viện) | | Bảo mật, phân quyền, outbox, lỗi Kafka, job nền, giới hạn tần suất |

Luồng sự kiện ví dụ: `order.approved` do trade-service phát. logistics, finance và platform tiêu thụ để cập nhật bản sao, công nợ, chỉ mục tìm kiếm và gửi thông báo.

Hợp đồng sự kiện: [specs/001-xnk-trade-management/contracts/events.md](specs/001-xnk-trade-management/contracts/events.md). Hợp đồng API OpenAPI nằm trong `specs/001-xnk-trade-management/contracts/openapi/`.

### Trợ lý AI "Trợ lý XNK"

Khung chat cho nhân viên nội bộ hỏi đáp bằng ngôn ngữ tự nhiên về hợp đồng, đơn hàng, công nợ, lô hàng và tỷ giá. Màn hình ở route `/assistant` của fe-noibo, API `POST /api/platform/v1/assistant/chat` (platform-service), gọi Claude Messages API hoặc Gemini `generateContent` bằng `RestClient`. Nhà cung cấp nào có khóa API (biến môi trường) thì khả dụng; người dùng chọn trên màn hình, danh sách lấy từ `GET /api/platform/v1/assistant/providers`, `POST /assistant/chat` nhận thêm `provider` tùy chọn (rỗng = mặc định).

- Công cụ chỉ đọc (HTTP GET), 8 công cụ: `search_contracts`, `get_contract`, `search_orders`, `get_order`, `search_shipments`, `get_shipment`, `get_account_summary`, `lookup_exchange_rate`. Không có công cụ ghi.
- Các công cụ gọi trade/finance/logistics bằng chính JWT của người dùng, nên quyền và phạm vi chi nhánh do các service đó quyết định. Bị từ chối thì model chỉ nhận thông báo lỗi ngắn.
- Chỉ realm nội bộ và quyền `report:view`; tài khoản đối tác nhận 403.
- Mỗi lần hỏi ghi một bản ghi `audit_log` (hành động `assistant.chat`, loại ACCESS) gồm câu hỏi (cắt 500 ký tự), nhà cung cấp, model và từng lần gọi công cụ (tên công cụ, tham số, kết quả thành công/lỗi), không ghi token hay nội dung kết quả. Không lưu lịch sử hội thoại.
- Giới hạn 20 yêu cầu mỗi phút cho mỗi người dùng (quá mức trả 429).

| Biến môi trường | Mặc định | Ghi chú |
|-----------------|----------|---------|
| `ANTHROPIC_API_KEY` | rỗng | Bí mật. Có khóa thì Claude khả dụng; không nhà cung cấp nào có khóa thì chat trả 503 |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Model Claude dùng cho trợ lý |
| `GEMINI_API_KEY` | rỗng | Bí mật. Có khóa thì Gemini khả dụng |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Model Gemini; tự kiểm tra model còn dùng được/có gói miễn phí trong AI Studio |
| `ASSISTANT_DEFAULT_PROVIDER` | rỗng | `claude` hoặc `gemini`; rỗng hoặc chưa có khóa thì lấy nhà cung cấp khả dụng đầu tiên (`claude`, rồi `gemini`) |
| `TRADE_SERVICE_URL`, `FINANCE_SERVICE_URL`, `LOGISTICS_SERVICE_URL` | `http://localhost:8082`, `:8084`, `:8083` | Địa chỉ các service mà công cụ gọi tới |
| `MASTER_SERVICE_URL` | `http://localhost:8081` | Địa chỉ master-service; công cụ `search_products` (tra sản phẩm lấy `productId` khi soạn nháp đơn) gọi tới đây, chỉ đọc |

Vận hành: [docs/runbook.md](docs/runbook.md) mục 5. Thiết kế: [docs/superpowers/specs/2026-12-20-ai-agent-design.md](docs/superpowers/specs/2026-12-20-ai-agent-design.md).

### Tài chính đơn hàng, L/C, phí container, cổng đối tác và AI đối chiếu chứng từ

| Tính năng | Làm gì | Service |
|-----------|--------|---------|
| Điều khoản thanh toán, nhắc nợ, tuổi nợ | Hợp đồng có tối đa 10 đợt thanh toán; khi duyệt đơn, công nợ được tách theo đợt và tính hạn. Nhắc trước hạn, đúng hạn và quá hạn. Báo cáo tuổi nợ theo đối tác và từng đồng tiền | trade, finance |
| Phí lưu container | Tính ngày miễn phí còn lại và phí dự kiến (demurrage, detention) theo một đơn giá phẳng, chỉ cho lô đường biển; nhắc khi sắp hết và khi đã quá | logistics |
| Giá vốn và lãi/lỗ theo đơn | Ghi chi phí theo đơn, phân bổ vào giá vốn đơn nhập, tính lãi/lỗ đơn xuất. Là số liệu quản trị, không phải sổ kế toán | finance |
| Đối tác thao tác trên cổng | Đối tác xác nhận đơn hoặc yêu cầu sửa, tự nộp chứng từ của mình; tệp vẫn được quét mã độc và nhân viên vẫn duyệt | trade, logistics |
| AI đối chiếu chứng từ | AI trích dữ liệu hóa đơn thương mại, phiếu đóng gói; code Java so với đơn hàng. Chỉ tham khảo, không đổi trạng thái chứng từ | platform |
| Thư tín dụng (L/C) | Theo dõi trạng thái, hạn giao hàng, hạn xuất trình và ngày hết hạn; nhắc khi còn 7, 3, 1, 0 ngày | trade |

Ba job mới chạy mỗi sáng: `debt-due-reminder` (finance), `lc-deadline-reminder` (trade), `container-free-time-reminder` (logistics); xem [docs/runbook.md](docs/runbook.md) mục 3.

> **AI đối chiếu chứng từ tắt mặc định.** Bật `DOCUMENT_CHECK_ENABLED=true` nghĩa là **nội dung chứng từ (hóa đơn, phiếu đóng gói, gồm giá và tên đối tác) được gửi tới nhà cung cấp AI bên ngoài** (Claude hoặc Gemini, theo lựa chọn của người dùng). Chỉ bật khi doanh nghiệp đã chấp thuận.

| Biến môi trường | Mặc định | Ghi chú |
|-----------------|----------|---------|
| `DOCUMENT_CHECK_ENABLED` | `false` | Công tắc AI đối chiếu chứng từ (platform-service). Khóa API, model và nhà cung cấp mặc định dùng chung với trợ lý AI ở trên; tắt hoặc chưa có khóa thì API trả 503 |
| `TRADE_JOBS_SCHEDULER_ENABLED` | `true` | Bật lịch job của trade-service (nhắc hạn L/C) |

Vận hành: [docs/runbook.md](docs/runbook.md) mục 6. Thiết kế: [docs/superpowers/specs/2026-12-26-six-features-design.md](docs/superpowers/specs/2026-12-26-six-features-design.md).

## Hạ tầng và công nghệ

### Backend

| Thành phần | Công nghệ |
|------------|-----------|
| Ngôn ngữ, runtime | Java 21 (Temurin), Maven Wrapper |
| Framework | Spring Boot 4.1.0, Spring MVC, Bean Validation |
| Bảo mật | Spring Security OAuth2 Resource Server, nhiều issuer (hai realm Keycloak) |
| Dữ liệu | Spring Data JPA, PostgreSQL, Flyway (migration theo schema) |
| Bộ nhớ đệm và giới hạn | Redis (cache quyền, pub/sub, khóa), Bucket4j (giới hạn theo người dùng hoặc API key), Resilience4j (retry, circuit breaker) |
| Sự kiện | Spring Kafka, outbox polling, `FOR UPDATE SKIP LOCKED` |
| Job theo lịch | ShedLock (khóa trong PostgreSQL) để chỉ một instance chạy tại một thời điểm |
| Tệp | MinIO (lưu tệp), ClamAV (quét), kiểm tra magic bytes, URL ký trước |
| Tìm kiếm | OpenSearch (opensearch-java) |
| Realtime | WebSocket STOMP (platform-service), Redis pub/sub khi có nhiều instance |
| Email | Spring Mail (SMTP) |
| Tài liệu API | springdoc-openapi |
| Quan sát | Actuator, Micrometer (Prometheus), OpenTelemetry, log JSON (logstash encoder) |
| Kiểm thử | JUnit 5, Spring Test, Testcontainers (PostgreSQL, Kafka), ArchUnit, JSON Schema validator |

### Giao diện

Angular 22, ng-zorro-antd 22, TypeScript 6, RxJS 7.8, SCSS. Chi tiết xem [docs/ui-overview.html](docs/ui-overview.html).

### Hạ tầng phát triển

File `deploy/docker-compose.yml` dựng các thành phần sau:

| Thành phần | Ảnh / phiên bản | Cổng (127.0.0.1) |
|------------|-----------------|------------------|
| PostgreSQL | `postgres:19` | 5432 |
| Redis | `redis:8-alpine` | 6379 |
| Kafka (KRaft, một nút) | `apache/kafka:4.1.0` | 29092 |
| OpenSearch (chỉ phát triển, tắt bảo mật) | `opensearchproject/opensearch:2.19.2` | 9200 |
| MinIO | đặt qua `MINIO_IMAGE` trong `deploy/.env` (chưa cố định tag) | 9000, 9001 |
| Keycloak | `quay.io/keycloak/keycloak:26.4.0` | 8080 |
| ClamAV | xem file compose | `CLAMAV_PORT` |
| MailHog (SMTP thử) | xem file compose | `MAILHOG_SMTP_PORT`, `MAILHOG_UI_PORT` |

Quan sát (Prometheus, Grafana, Loki, Alloy) nằm trong `deploy/docker-compose.observability.yml`. Nginx được cấu hình trong `deploy/nginx/nginx.conf` (hai máy chủ ảo, TLS, giới hạn 20 yêu cầu mỗi giây theo IP, chặn `/internal`).

## Đăng nhập và phân quyền

- Hai realm Keycloak: `xnk-internal` cho nhân viên và `xnk-partner` cho đối tác. Tách realm để không lộ danh bạ nhân viên.
- Giao diện dùng OIDC Authorization Code + PKCE (S256).
- JWT chỉ mang `sub` và tên realm role. Quyền, role và phạm vi không nằm trong token.
- Mỗi service lấy `access-context` từ master-service, lưu đệm trong Redis 3 phút. Khi nhận `user.scope_changed`, đệm bị xóa. Nếu master-service không phản hồi, service dùng đệm cũ tối đa 10 phút rồi **từ chối** (fail closed).
- Giao diện chỉ ẩn hoặc chặn điều hướng theo quyền. Backend luôn là nơi kiểm tra thật và trả 403.

## Cấu trúc repo

```
backend/        Maven multi-module: xnk-common, master, trade, logistics, finance, platform
frontend/       Angular workspace: fe-noibo, fe-doitac, shared-ui, api-client
deploy/         docker-compose, Nginx, Keycloak realm, Prometheus/Grafana/Loki, sao lưu, seed
docs/           kiến trúc, cài đặt môi trường, sổ tay vận hành, README giao diện
specs/          đặc tả, kế hoạch, nghiên cứu, hợp đồng API và sự kiện, nhiệm vụ
tests/perf/     kiểm thử hiệu năng
scripts/        check-prereqs.ps1 (kiểm tra công cụ trên Windows)
```

## Khởi động nhanh

Yêu cầu: Node.js, JDK 21, Docker Desktop (tối thiểu 8 GB RAM cho Docker). Chi tiết và xử lý sự cố: [docs/dev-setup.md](docs/dev-setup.md).

**1. Kiểm tra công cụ**

```powershell
powershell -ExecutionPolicy Bypass -File scripts\check-prereqs.ps1
```

**2. Tạo `deploy/.env` và khởi động hạ tầng**

```powershell
copy deploy\.env.example deploy\.env
```

Mở `deploy\.env`, thay mọi `CHANGE_ME_*` bằng giá trị thật. Mẫu đã có đủ các biến dưới đây, bước 3 và 4 cần chúng:

| Biến | Cách lấy |
|------|----------|
| `MINIO_IMAGE` | Image MinIO bạn đã kiểm tra pull được trên máy. Mẫu để placeholder `minio/minio:CHANGE_ME_MINIO_TAG`, repo chưa có tag đã xác minh. Với placeholder, `docker compose config` vẫn qua nhưng `up` lỗi khi pull image |
| `KEYCLOAK_ADMIN_CLIENT_SECRET` | Tự đặt, chuỗi ngẫu nhiên dài |
| `SVC_INTERNAL_CLIENT_SECRET` | Tự đặt, chuỗi ngẫu nhiên dài |
| `SEED_USER_PASSWORD` | Mật khẩu tạm cho người dùng mẫu, chỉ cần khi chạy profile `seed` |

Lưu ý: các service Spring không tự đọc `deploy\.env`. Khi chạy `java -jar`, phải đặt biến trong cửa sổ PowerShell như ở bước 4. `PARTNER_ENCRYPTION_KEY` có placeholder trong mẫu, nhưng giá trị thật nên tạo bằng lệnh ở bước 4.

Khởi động hạ tầng:

```powershell
docker compose -f deploy\docker-compose.yml up -d
docker compose -f deploy\docker-compose.yml ps
```

Đợi các container `healthy`. Keycloak mất khoảng một phút, ClamAV lâu hơn vì tải cơ sở dữ liệu chữ ký. Service `kafka-init` tự tạo topic nghiệp vụ.

**3. Đồng bộ client Keycloak (một lần sau khi Keycloak lên)**

Nạp biến từ `deploy\.env` vào phiên PowerShell hiện tại, rồi chạy script:

```powershell
Get-Content deploy\.env | Where-Object { $_ -match '^\s*[A-Z_]+=' } | ForEach-Object {
  $k, $v = $_ -split '=', 2
  [Environment]::SetEnvironmentVariable($k.Trim(), $v.Trim(), 'Process')
}
node deploy\keycloak\bootstrap-service-clients.mjs
```

Script tạo client `xnk-master-admin` và đặt secret cho `svc-internal`. Thiếu bước này, master-service không đọc được quyền người dùng. Chạy lại nhiều lần không gây hại.

**4. Chạy backend (năm service, mỗi service một cửa sổ terminal)**

Tạo khóa mã hóa cho cột đối tác (chạy một lần, dán vào `PARTNER_ENCRYPTION_KEY`):

```powershell
$b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

Mỗi service dùng role PostgreSQL riêng, lấy `DB_PASSWORD` từ biến tương ứng trong `deploy\.env`. Mọi service đều cần:

- `KAFKA_BOOTSTRAP_SERVERS=localhost:29092`. Mặc định trong code là `9092`, nhưng compose publish Kafka ở `29092`.
- `REDIS_PASSWORD`, cùng giá trị với `deploy\.env`. Redis có mật khẩu, còn mặc định trong service là rỗng.

| Service | Cổng | `DB_PASSWORD` lấy từ | Biến bổ sung |
|---------|------|----------------------|--------------|
| `master-service` | 8081 | `XNK_DB_PASSWORD_MASTER` | `PARTNER_ENCRYPTION_KEY`, `KEYCLOAK_ADMIN_CLIENT_SECRET` |
| `trade-service` | 8082 | `XNK_DB_PASSWORD_TRADE` | không |
| `logistics-service` | 8083 | `XNK_DB_PASSWORD_LOGISTICS` | `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` |
| `finance-service` | 8084 | `XNK_DB_PASSWORD_FINANCE` | không |
| `platform-service` | 8085 | `XNK_DB_PASSWORD_PLATFORM` | `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` |

Với môi trường phát triển, `MINIO_ACCESS_KEY` và `MINIO_SECRET_KEY` đặt bằng `MINIO_ROOT_USER` và `MINIO_ROOT_PASSWORD` trong `deploy\.env`.

Chạy bằng cách đóng gói rồi chạy jar. Lệnh `.\mvnw.cmd -pl <service> -am spring-boot:run` **không chạy được**: plugin cũng được gọi trên module cha và `xnk-common`, không có main class, nên Maven dừng với lỗi `Unable to find a suitable main class`.

Ví dụ master-service (thay các giá trị `<...>`):

```powershell
cd backend
$env:DB_PASSWORD = '<XNK_DB_PASSWORD_MASTER>'
$env:REDIS_PASSWORD = '<REDIS_PASSWORD>'
$env:KAFKA_BOOTSTRAP_SERVERS = 'localhost:29092'
$env:PARTNER_ENCRYPTION_KEY = '<khóa base64 vừa tạo>'
$env:KEYCLOAK_ADMIN_CLIENT_SECRET = '<KEYCLOAK_ADMIN_CLIENT_SECRET>'
.\mvnw.cmd -pl master-service -am package -DskipTests
java -jar master-service\target\master-service-0.1.0-SNAPSHOT.jar
```

Chạy master trước, các service khác lấy quyền từ master.

Nếu cần dữ liệu mẫu (chi nhánh, đối tác, người dùng mẫu), đặt thêm `$env:SEED_USER_PASSWORD` và chạy jar với profile `seed`:

```powershell
$env:SEED_USER_PASSWORD = '<SEED_USER_PASSWORD>'
java -jar master-service\target\master-service-0.1.0-SNAPSHOT.jar --spring.profiles.active=seed
```

Các service còn lại làm tương tự, thay tên service, cổng và biến theo bảng. Ví dụ trade-service, trong cửa sổ terminal riêng:

```powershell
cd backend
$env:DB_PASSWORD = '<XNK_DB_PASSWORD_TRADE>'
$env:REDIS_PASSWORD = '<REDIS_PASSWORD>'
$env:KAFKA_BOOTSTRAP_SERVERS = 'localhost:29092'
.\mvnw.cmd -pl trade-service -am package -DskipTests
java -jar trade-service\target\trade-service-0.1.0-SNAPSHOT.jar
```

Kiểm tra một service đã sẵn sàng (đổi cổng theo service):

```powershell
Invoke-RestMethod http://localhost:8081/actuator/health
```

Kết quả `status = UP` là sẵn sàng.

Cách nhanh: script `scripts\dev-backend.ps1` nạp `deploy\.env`, build jar nếu thiếu, chỉ chạy service nào chưa lắng nghe cổng và chờ `UP`. Chạy lại bất cứ lúc nào khi một service sập.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1
powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1 platform
```

Dev server hiện `ECONNREFUSED` ở `/api/<service>` hoặc `ws proxy error` nghĩa là service ở cổng đích chưa chạy (`/api/platform` và `/api/common` là 8085). Chạy lại script trên, không cần sửa frontend.

**5. Chạy giao diện**

```powershell
cd frontend
npm ci
npx ng serve fe-noibo --port 4200
```

Cổng đối tác: `npx ng serve fe-doitac --port 4201`. Dev server chuyển `/api/<service>` sang `localhost:8081–8085` qua `proxy.conf.json`.

**Lưu ý đăng nhập.** Realm Keycloak chỉ cho phép chuyển hướng về `https://noibo.localhost/*` và `https://doitac.localhost/*`. Mở giao diện trực tiếp tại `localhost:4200` sẽ bị từ chối đăng nhập. Muốn đăng nhập thật cần Nginx với chứng chỉ TLS cho `noibo.localhost` và `doitac.localhost`, và thêm hai tên này vào tệp hosts. Nginx hiện chưa nằm trong compose, nên bước này chưa tự động hóa.

Để xem giao diện bằng dữ liệu mẫu, đặt `<meta name="xnk-data-source" content="fixture">` trong `frontend\projects\fe-noibo\src\index.html` (mặc định là `api`). Chưa kiểm tra chế độ này có bỏ qua đăng nhập hay không.

### Lỗi thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|-------------|-------------|------------|
| Service không kết nối được Kafka | `KAFKA_BOOTSTRAP_SERVERS` để mặc định `localhost:9092` | Đặt `localhost:29092` cho mọi service |
| Service dừng ngay khi khởi động, log báo không kết nối được PostgreSQL (`password authentication failed for user "xnk_<service>"`) | Thiếu hoặc sai `DB_PASSWORD` | Đặt đúng biến `XNK_DB_PASSWORD_*` trong cùng cửa sổ PowerShell trước khi chạy `java -jar`. Đã kiểm tra khi thiếu `DB_PASSWORD` thì master dừng ở bước Flyway |
| Master dừng khi khởi động, báo lỗi về `PARTNER_ENCRYPTION_KEY` | Khóa không phải 32 byte base64 | Tạo lại khóa bằng lệnh ở bước 4 |
| Service báo lỗi kết nối Redis hoặc `NOAUTH` | Thiếu `REDIS_PASSWORD` trong cửa sổ đó | Đặt `REDIS_PASSWORD` giống `deploy\.env` |
| Màn hình báo lỗi tải, quyền người dùng không hiện | Keycloak chưa chạy bootstrap, master không đọc được quyền | Đợi Keycloak `healthy`, nạp `deploy\.env` rồi chạy `node deploy\keycloak\bootstrap-service-clients.mjs` |
| Script bootstrap báo `Thiếu biến môi trường` | Chưa nạp `deploy\.env` vào cửa sổ hiện tại | Chạy lại khối lệnh nạp biến ở bước 3 |
| `docker compose up` lỗi khi pull MinIO | `MINIO_IMAGE` còn placeholder | Đặt một image MinIO pull được trên máy bạn |
| Đăng nhập lỗi `redirect_uri` ở `localhost:4200` | Realm chỉ cho `https://noibo.localhost/*` | Dùng Nginx có TLS và tệp hosts (xem lưu ý đăng nhập ở trên) |
| Cổng 8081 đến 8085 đã bị chiếm | Có tiến trình khác đang dùng cổng | Đổi bằng `SERVER_PORT` cho service đó (kéo theo `MASTER_SERVICE_URL` nếu là master) |
| Trình duyệt bị chặn WebSocket qua `https://noibo.localhost` | `WS_ALLOWED_ORIGINS` mặc định là `http://localhost:4200` | Đặt `WS_ALLOWED_ORIGINS=https://noibo.localhost` cho platform-service |

Nếu `auth.localhost` không phân giải được, thêm `127.0.0.1 auth.localhost` vào tệp hosts. Token Keycloak có issuer `http://auth.localhost:8080`, nên các service cần phân giải được tên này.

## Kiểm thử và CI

| Phạm vi | Lệnh |
|---------|------|
| Backend (unit và integration, cần Docker) | `cd backend` rồi `sh ./mvnw -B -ntp verify` |
| Frontend unit | `cd frontend` rồi `npx vitest run` |
| Frontend e2e | `cd frontend` rồi `npx playwright test` |
| Build giao diện | `cd frontend` rồi `npx ng build fe-noibo` |

CI nằm trong `.github/workflows/`:

- `ci.yml`: build và test backend, lint, test, build frontend, kiểm tra cấu hình deploy.
- `security.yml`: OWASP Dependency-Check cho backend, chặn lỗi từ CVSS 7.

## Tài liệu liên quan

- [docs/architecture.md](docs/architecture.md): kiến trúc, sự kiện Kafka, luồng dữ liệu
- [docs/ui-overview.html](docs/ui-overview.html): README dành cho giao diện
- [docs/dev-setup.md](docs/dev-setup.md): cài đặt môi trường Windows
- [docs/runbook.md](docs/runbook.md): sổ tay vận hành (topic `*.dlt`, tái lập chỉ mục, sao lưu)
- [deploy/README.md](deploy/README.md): hạ tầng và triển khai
- [frontend/README.md](frontend/README.md): lệnh Angular CLI cơ bản
- [specs/001-xnk-trade-management/](specs/001-xnk-trade-management/): đặc tả, kế hoạch, nghiên cứu, hợp đồng, nhiệm vụ
- [docs/superpowers/specs/2026-12-17-xnk-design.md](docs/superpowers/specs/2026-12-17-xnk-design.md): bản thiết kế tổng thể (nháp)

## Lưu ý an toàn

- Không commit `deploy/.env`, khóa TLS riêng hoặc mật khẩu thật. Mọi giá trị trong `.env.example` là placeholder.
- Dữ liệu chứng từ có thông tin nhạy cảm. Mọi truy cập tệp được ghi vào nhật ký kiểm toán.
