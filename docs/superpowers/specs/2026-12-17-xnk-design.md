# Thiết kế: Hệ thống quản lý xuất nhập khẩu đa chi nhánh (XNK)

Trạng thái: **Bản nháp chờ duyệt**
Ngày: 2026-12-17
Repo đích: `TruongKinn/Claude-AI`

## 1. Mục đích

Một hệ thống duy nhất để theo dõi toàn bộ giao dịch ngoại thương, từ hợp đồng, đơn hàng, chứng từ, lô hàng, kho đến công nợ đa tiền tệ, cho cả luồng nhập khẩu và xuất khẩu.

Người dùng nội bộ làm việc theo vai trò và phạm vi chi nhánh. Đối tác nước ngoài (nhà cung cấp, khách hàng) đăng nhập để xem đơn và chứng từ của chính họ.

## 2. Mục tiêu (Goals)

- Quản lý hợp đồng, đơn hàng nhập và xuất, có điều khoản Incoterms và đồng tiền giao dịch.
- Lập, nộp và duyệt chứng từ (hóa đơn thương mại, phiếu đóng gói, B/L hoặc AWB, C/O) theo quy trình có người lập và người duyệt tách biệt.
- Theo dõi lô hàng và trạng thái giao nhận.
- Quản lý kho theo chi nhánh.
- Tính công nợ đa tiền tệ với tỷ giá theo ngày giao dịch, tính thuế nhập khẩu và VAT theo cấu hình.
- Phân quyền theo vai trò và phạm vi (chi nhánh, đối tác, đồng tiền, giá trị hợp đồng).
- Đối tác bên ngoài có cổng riêng để xem đơn và tải chứng từ.
- Có nhật ký kiểm toán cho mọi thay đổi nghiệp vụ.

## 3. Không làm (Non-goals)

- Không kết nối trực tiếp với hệ thống hải quan (VNACCS hoặc tương đương). Tờ khai chỉ được lập và lưu trong hệ thống.
- Không tích hợp cổng thanh toán quốc tế. Ghi nhận thanh toán bằng nhập liệu thủ công hoặc qua file đối soát.
- Không khai thuế thật. Hệ thống tính toán theo bảng thuế cấu hình được.
- Không làm ứng dụng di động riêng trong giai đoạn 1 và 2.

## 4. Ràng buộc (Constraints)

- Thuế suất, biểu thuế và quy định phải cấu hình được và có ngày hiệu lực.
- Tỷ giá lấy theo ngày giao dịch, lưu lại để đối soát.
- Dữ liệu chứng từ có thể chứa thông tin nhạy cảm, phải kiểm soát truy cập và ghi log.
- Phiên bản công nghệ lấy theo bản ổn định mới nhất tại thời điểm triển khai, và được xác nhận trước khi cài đặt.

## 5. Các phương án đã cân nhắc

| Phương án | Ưu điểm | Nhược điểm | Kết luận |
|---|---|---|---|
| A. Đơn giản: Spring Security với JWT tự cấp, role cố định | Ít thành phần, dễ chạy | Phân quyền theo phạm vi khó mở rộng, không có SSO | Loại |
| B. Nặng: RBAC đa tầng, Keycloak, Redis, WebSocket | Gần hệ thống thật | Nhiều thành phần, khó vận hành cho một đội nhỏ | Một phần |
| C. Cân bằng: Keycloak làm IdP, JWT cho API, RBAC và phạm vi tự xây | Có SSO, phân quyền linh hoạt, vẫn kiểm soát được | Cần cấu hình Keycloak và đồng bộ role | **Chọn** |

**Lý do chọn C:** bạn cần cả SSO (Keycloak) lẫn JWT, nên Keycloak cấp token và backend kiểm tra token như một resource server. Phân quyền theo phạm vi (chi nhánh, đối tác, đồng tiền) do backend tự quản lý, vì Keycloak không phù hợp để mô hình hóa các quy tắc nghiệp vụ này.

## 6. Kiến trúc

Kiến trúc gồm **5 service backend** chia theo nhóm nghiệp vụ, cùng **2 frontend Angular**. Mỗi service là một ứng dụng Spring Boot riêng, có schema PostgreSQL riêng. Các service giao tiếp qua REST nội bộ khi cần đọc dữ liệu, và qua sự kiện Kafka khi cần báo thay đổi trạng thái.

### Các module

| Service | Gồm module | Trách nhiệm |
|---|---|---|
| `master-service` | identity, partner, catalog, tax | Người dùng (đồng bộ từ Keycloak, gán role và phạm vi), đối tác, sản phẩm, mã HS, biểu thuế có ngày hiệu lực |
| `trade-service` | contract, order | Hợp đồng ngoại thương, Incoterms, đơn đặt hàng nhập và xuất, nhập đơn hàng từ Excel |
| `logistics-service` | document, shipment, warehouse | Chứng từ có quy trình lập và duyệt (tệp lưu trên MinIO), lô hàng, container, vận đơn, kho theo chi nhánh |
| `finance-service` | finance | Công nợ đa tiền tệ, tỷ giá, tính thuế, đối chiếu thanh toán, các job tài chính |
| `platform-service` | notification, audit, reporting | Thông báo realtime và email, nhật ký thay đổi, báo cáo, đồng bộ OpenSearch, xuất báo cáo lớn |

**Phân công job batch theo service:**
- `finance-service`: `exchange-rate-sync`, `ar-ap-revaluation`, `tax-table-refresh`
- `trade-service`: `order-import`
- `platform-service`: `report-export`, `reindex-opensearch`

**Nguyên tắc ranh giới:**
- Mỗi service chỉ ghi vào schema của chính nó. Không đọc trực tiếp schema của service khác.
- Cần dữ liệu của service khác thì gọi REST nội bộ, có timeout và circuit breaker (Resilience4j).
- Thay đổi trạng thái được phát qua Kafka, các service khác tự cập nhật bản sao cần thiết.

**Frontend:**
- `fe-noibo`: ứng dụng nội bộ cho nhân viên các chi nhánh và giám đốc, Angular 22 và ng-zorro-antd 22.
- `fe-doitac`: cổng đối tác nước ngoài, Angular 22, giao diện tiếng Anh là chính. Có tài khoản và luồng đăng nhập riêng qua Keycloak, quyền bị giới hạn ở dữ liệu của đối tác.
- Hai frontend nằm trong một workspace Angular chung, dùng chung thư viện component (`shared-ui`) và client API sinh từ OpenAPI, nhưng build và triển khai riêng.

**Định tuyến:** Nginx điều hướng theo tên miền. Ví dụ `noibo.<domain>` tới `fe-noibo`, `doitac.<domain>` tới `fe-doitac`, `/api/master/` tới `master-service`, và tương tự cho các service còn lại.

## 7. Xác thực và phân quyền

### Xác thực

1. Người dùng nội bộ và đối tác đăng nhập qua **Keycloak** (OIDC, Authorization Code với PKCE từ Angular).
2. Keycloak cấp **access token (JWT)** và refresh token.
3. Backend Spring Boot đóng vai trò OAuth2 Resource Server, kiểm tra chữ ký JWT qua JWKS của Keycloak.
4. Keycloak là nơi quản lý mật khẩu, MFA và đăng nhập một lần. Backend không lưu mật khẩu.

### Phân quyền

Mô hình gồm ba lớp:

1. **Role** (vai trò): gắn với người dùng, ví dụ `GIAM_DOC_XNK`, `NV_KINH_DOANH`, `NV_CHUNG_TU`, `LOGISTICS`, `THU_KHO`, `KE_TOAN`, `HAI_QUAN_XEM`, `DOI_TAC`.
2. **Permission** (quyền): gắn với role, ví dụ `order:create`, `order:approve`, `document:submit`, `document:approve`, `finance:view`.
3. **Phạm vi** (scope): gắn với người dùng theo từng loại: chi nhánh, đối tác, đồng tiền, ngưỡng giá trị hợp đồng.

Ví dụ: nhân viên kinh doanh chi nhánh Hà Nội chỉ tạo và xem đơn của đối tác mình phụ trách, và chỉ với đồng USD và EUR.

**Quy tắc nghiệp vụ:**
- Người lập chứng từ không được tự duyệt chứng từ đó (kiểm tra ở tầng service, không chỉ ở giao diện).
- Hợp đồng vượt ngưỡng giá trị cần Giám đốc XNK duyệt.
- Đối tác chỉ thấy đơn và chứng từ có liên kết với tài khoản của họ.

**Kiểm soát ở backend:** mọi truy vấn đều lọc theo phạm vi của người dùng đăng nhập. Không tin vào việc giao diện ẩn nút.

### Phân quyền ở Angular

Angular dùng guard và directive để ẩn hoặc khóa thao tác theo quyền. Đây chỉ là lớp trải nghiệm. Backend luôn kiểm tra lại.

## 8. Dữ liệu và luồng sự kiện

### Cơ sở dữ liệu

- PostgreSQL 19, schema theo module, quản lý migration bằng Flyway.
- Tiền tệ lưu dạng số thập phân chính xác (không dùng float), kèm mã đồng tiền ISO.
- Tỷ giá lưu theo ngày và nguồn, để tái tính toán được.
- Chứng từ đính kèm lưu trên MinIO, database chỉ lưu đường dẫn và mã băm.

### Sự kiện Kafka

Sự kiện được phát qua **Transactional Outbox**: ghi sự kiện vào bảng outbox trong cùng transaction với nghiệp vụ, rồi một tiến trình chuyển tiếp đẩy lên Kafka. Cách này tránh mất sự kiện khi lỗi xảy ra giữa chừng.

Các sự kiện chính:
- `contract.approved`, `order.created`, `order.approved`
- `document.submitted`, `document.approved`, `document.rejected`
- `shipment.status_changed`
- `payment.received`
- `exchange_rate.updated`

Người tiêu thụ:
- `notification` gửi thông báo realtime và email.
- `reporting` đồng bộ sang OpenSearch.
- `finance` cập nhật công nợ.
- `audit` ghi nhật ký.

Mỗi consumer xử lý trùng lặp an toàn (idempotent) bằng mã sự kiện.

### OpenSearch

Chỉ mục cho chứng từ, đơn hàng và đối tác, phục vụ tìm kiếm toàn văn và lọc theo nhiều tiêu chí. Dữ liệu gốc vẫn ở PostgreSQL. OpenSearch có thể dựng lại từ đầu.

## 9. Batch và job định kỳ (Spring Batch)

| Job | Lịch | Mô tả |
|---|---|---|
| `exchange-rate-sync` | Hằng ngày | Lấy tỷ giá từ nguồn cấu hình, lưu theo ngày |
| `ar-ap-revaluation` | Cuối ngày | Tính lại công nợ theo tỷ giá mới |
| `tax-table-refresh` | Khi có thay đổi | Nạp biểu thuế mới theo ngày hiệu lực |
| `order-import` | Theo yêu cầu | Nhập đơn hàng hàng loạt từ file Excel, có kiểm tra từng dòng |
| `report-export` | Theo yêu cầu | Xuất báo cáo lớn ra Excel, chạy nền |
| `reindex-opensearch` | Theo yêu cầu | Dựng lại chỉ mục tìm kiếm |

Các job có khả năng chạy lại từ điểm dừng, ghi nhật ký lỗi theo từng bản ghi, và không bị chạy song song trùng lặp.

## 10. Giao diện (Angular 22 và ng-zorro-antd 22)

- Layout chung: thanh điều hướng theo quyền, chuyển đổi chi nhánh khi người dùng có nhiều phạm vi.
- Trang chính theo vai trò: bảng điều khiển khác nhau cho giám đốc, kinh doanh, chứng từ, kho, kế toán.
- Mẫu CRUD dùng `nz-table`, `nz-form`, bộ lọc nhiều điều kiện.
- Luồng duyệt chứng từ có dòng thời gian trạng thái.
- Thông báo realtime bằng WebSocket hiển thị trên thanh thông báo.
- Cổng đối tác là frontend riêng (`fe-doitac`), dùng chung `shared-ui` nhưng có layout, route và luồng đăng nhập riêng.

Phần thiết kế giao diện chi tiết sẽ chốt sau khi duyệt tài liệu này, bằng bản mẫu có thể xem trước.

## 11. Quan sát và vận hành

- Spring Boot Actuator và Micrometer xuất số liệu cho Prometheus.
- Grafana có các dashboard: sức khỏe dịch vụ, số đơn và chứng từ theo trạng thái, lỗi batch, độ trễ consumer Kafka (lag), tỷ lệ đăng nhập thất bại.
- Loki nhận log có mã truy vết. OpenTelemetry gắn mã truy vết xuyên các module và Kafka.
- Cảnh báo khi lag Kafka vượt ngưỡng, khi job batch thất bại, khi tỷ giá không cập nhật.

## 12. Kiểm thử

- **Backend**: JUnit 5 cho logic nghiệp vụ, Testcontainers chạy PostgreSQL, Kafka, Redis, OpenSearch, Keycloak thật trong test tích hợp.
- **Kiểm thử phân quyền**: bộ test riêng cho từng role và phạm vi, kiểm tra cả việc bị từ chối.
- **Frontend**: Vitest cho component và service, Playwright cho các luồng chính (tạo đơn, lập và duyệt chứng từ, đăng nhập đối tác).
- **CI**: GitHub Actions chạy build, test và kiểm tra phiên bản dependency.

## 13. Triển khai

- Docker Compose cho môi trường phát triển: PostgreSQL, Redis, Kafka, OpenSearch, MinIO, Keycloak, Prometheus, Grafana, Loki, Nginx.
- Nginx làm reverse proxy, kết thúc TLS.
- Biến môi trường và bí mật lưu ngoài mã nguồn.

## 14. Lộ trình

**Giai đoạn 1 (đã chốt: có Kafka và OpenSearch):**
1. Nền tảng: Keycloak, xác thực JWT, RBAC và phạm vi, chi nhánh, đối tác, sản phẩm, audit.
2. Nghiệp vụ cốt lõi: hợp đồng, đơn hàng, chứng từ có quy trình duyệt, lô hàng, kho.
3. Sự kiện Kafka (outbox), thông báo realtime, OpenSearch, batch cơ bản (tỷ giá, nhập đơn hàng).
4. Tài chính: công nợ đa tiền tệ, thuế, đối chiếu thanh toán, cổng đối tác.
5. Báo cáo, Grafana dashboard, hoàn thiện kiểm thử.

Mỗi bước kết thúc bằng bản chạy được, có kiểm thử.

## 15. Điểm còn mở

- Nguồn tỷ giá nào được dùng (ngân hàng, nhà cung cấp dữ liệu, nhập tay)?
- Biểu thuế áp dụng: bộ quy định nào, ai cập nhật?
- Số lượng người dùng và chi nhánh dự kiến, để chọn cấu hình hạ tầng.
- Môi trường máy chủ: máy cá nhân, VPS hay đám mây?
- Phiên bản Java và Node trên máy bạn (cần để kiểm tra tương thích).
- Mục tiêu hiệu năng, RPO và RTO (mục 16.6 và 16.7).
- Chính sách lưu trữ chứng từ theo quy định kế toán (mục 16.3).
- Ngưỡng rate limit cụ thể cho từng nhóm endpoint và đối tác (mục 16.1).

## 16. Yêu cầu phi chức năng

### 16.1 Rate limit và chống lạm dụng

- **Đặt ở Nginx và Spring**: Nginx giới hạn số request theo IP ở tầng đầu (ví dụ 20 request/giây cho API thường). Spring áp thêm giới hạn theo người dùng và theo API key đối tác, lưu bộ đếm trong Redis để dùng chung giữa các instance.
- **Mức giới hạn theo nhóm**:
  - Đăng nhập và lấy token: rất chặt (ví dụ 5 lần sai/phút/IP, sau đó khóa tạm). Có thể dùng bảo vệ brute-force của Keycloak.
  - API nghiệp vụ: theo người dùng, có ngưỡng riêng cho đối tác.
  - Nhập hàng loạt và xuất báo cáo: giới hạn số job đồng thời trên mỗi người dùng.
  - Webhook hoặc API đối tác: theo API key, có hạn mức theo ngày.
- **Phản hồi khi vượt ngưỡng**: HTTP 429 kèm header `Retry-After` và `X-RateLimit-Remaining`.
- **Thuật toán**: token bucket, cấu hình được theo nhóm endpoint, không cứng trong mã.
- **Ngoại lệ**: tài khoản dịch vụ nội bộ (batch, consumer Kafka) không bị giới hạn theo người dùng nhưng có giới hạn tổng.

### 16.2 Bảo mật ứng dụng

- **CORS**: chỉ cho phép đúng các origin của Angular (nội bộ và cổng đối tác), không dùng `*`.
- **CSRF**: API dùng Bearer token nên tắt CSRF cho API; nếu có cookie phiên thì bật lại.
- **Header bảo mật**: HSTS, Content-Security-Policy, X-Content-Type-Options, Referrer-Policy.
- **Kiểm tra đầu vào**: Bean Validation ở DTO, kiểm tra loại và kích thước tệp tải lên (giới hạn ví dụ 20 MB, chỉ cho PDF, XLSX và ảnh).
- **Quét tệp**: tệp chứng từ được quét mã độc trước khi lưu (ClamAV hoặc dịch vụ tương đương ở giai đoạn 2).
- **Bí mật**: mật khẩu, khóa API và khóa ký lưu trong biến môi trường hoặc kho bí mật, không nằm trong mã nguồn hay file cấu hình được commit.
- **Mã hóa**: TLS cho mọi kết nối bên ngoài. Dữ liệu nhạy cảm (số tài khoản ngân hàng của đối tác, mã số thuế) mã hóa ở mức cột.
- **Phụ thuộc**: quét lỗ hổng thư viện trong CI (OWASP Dependency-Check hoặc tương đương).

### 16.3 Dữ liệu cá nhân và nhật ký

- Che dữ liệu nhạy cảm trong log (số tài khoản, email, số điện thoại).
- Nhật ký truy cập chứng từ: ai xem, tải, sửa, lúc nào.
- Chính sách lưu trữ: xác định thời gian giữ chứng từ và dữ liệu giao dịch (quy định kế toán thường yêu cầu nhiều năm). Cần xác nhận với bộ phận kế toán.
- Cho phép xóa hoặc ẩn dữ liệu cá nhân của đối tác theo yêu cầu, nhưng không xóa chứng từ kế toán đã ghi sổ.

### 16.4 API và hợp đồng giao diện

- Phiên bản API ở đường dẫn: `/api/v1/...`.
- Định dạng lỗi thống nhất theo chuẩn RFC 9457 (Problem Details).
- Phân trang bằng cursor cho danh sách lớn, phân trang offset cho danh sách nhỏ.
- Idempotency-Key cho các thao tác tạo mới (tạo đơn, nộp chứng từ) để tránh tạo trùng khi mạng lỗi.
- Tài liệu API sinh tự động bằng springdoc-openapi, Angular dùng client sinh từ OpenAPI.

### 16.5 Cache

- Redis cache cho dữ liệu đọc nhiều và ít thay đổi: danh mục sản phẩm, mã HS, biểu thuế, tỷ giá trong ngày.
- Xóa cache khi dữ liệu gốc thay đổi, qua sự kiện Kafka.
- Không cache dữ liệu phân quyền theo người dùng quá lâu. Thời gian sống của cache phân quyền ngắn (vài phút).

### 16.6 Hiệu năng và độ sẵn sàng

- Mục tiêu ban đầu (cần xác nhận): API nghiệp vụ p95 dưới 500 ms, danh sách có phân trang dưới 1 s, batch nhập 5.000 dòng dưới 5 phút.
- Health check: liveness và readiness tách riêng qua Actuator.
- Kafka consumer có retry với backoff và dead-letter topic cho sự kiện lỗi.
- Đóng gói từng module để chạy nhiều instance phía sau Nginx.

### 16.7 Sao lưu và khôi phục

- Sao lưu PostgreSQL hằng ngày, giữ bản sao ở vị trí khác, kiểm tra khôi phục định kỳ (ít nhất hằng tháng).
- MinIO có bản sao (replication hoặc sao lưu định kỳ).
- Mục tiêu RPO (mất dữ liệu tối đa) và RTO (thời gian khôi phục tối đa) cần bạn xác nhận. Đề xuất ban đầu: RPO 24 giờ, RTO 4 giờ.

### 16.8 Múi giờ, tiền tệ, ngôn ngữ

- Lưu thời gian dạng UTC, hiển thị theo múi giờ của chi nhánh.
- Ngày hiệu lực của tỷ giá và thuế tính theo múi giờ Việt Nam để tránh lệch ngày.
- Giao diện tiếng Việt và tiếng Anh (cổng đối tác nước ngoài cần tiếng Anh). Dùng cơ chế i18n của Angular.

## 17. Các quyết định tôi tự chọn (có thể đổi)

- Gom thành 5 service theo nhóm nghiệp vụ thay vì một service cho mỗi module (14 service), để giảm số thành phần cần vận hành. Có thể tách thêm sau nếu một nhóm tăng tải.
- Một cụm PostgreSQL với schema riêng cho mỗi service, thay vì một database riêng cho từng service, để giảm chi phí vận hành.
- Transactional Outbox để đảm bảo sự kiện Kafka nhất quán với database.
- Tiền tệ dùng kiểu số thập phân, không dùng float.
- Chứng từ lưu trên MinIO, không lưu trong database.
- Keycloak giữ mật khẩu và MFA, backend không lưu mật khẩu.
