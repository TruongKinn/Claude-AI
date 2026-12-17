# Research: Hệ thống quản lý xuất nhập khẩu đa chi nhánh (XNK)

**Feature**: `001-xnk-trade-management` | **Date**: 2026-12-17 | **Plan**: [plan.md](./plan.md)

Tài liệu này chốt các quyết định kỹ thuật cho plan. Đầu vào là [spec.md](./spec.md) và tài liệu thiết kế [2026-12-17-xnk-design.md](../../docs/superpowers/specs/2026-12-17-xnk-design.md). Các quyết định đã được thiết kế chốt (Keycloak, Kafka, OpenSearch, 5 service, outbox...) không bàn lại ở đây; mục này chỉ ghi các quyết định còn thiếu và các điểm cần kiểm chứng.

Quy ước: **Xác minh** = đã tra cứu ngày 2026-12-17. **Giả định** = chưa có dữ kiện, cần bạn xác nhận.

## 1. Phiên bản và môi trường

### R1. Phiên bản Java và Spring Boot

- **Decision**: Spring Boot 4.1.x trên Java 21 LTS. Java 17 (bản đang có trên máy) vẫn là mức tối thiểu chạy được.
- **Rationale**: Spring Boot 4.x đặt Java 17 làm mức tối thiểu và hỗ trợ tới Java 26 (xác minh). Java 21 LTS có virtual threads, phù hợp các service nhiều I/O (gọi REST nội bộ, Kafka, MinIO). Bản 4.2 hướng tới tháng 11/2026 nhưng chưa thấy bằng chứng đã phát hành, nên dùng dòng 4.1.
- **Alternatives**: Spring Boot 3.5 (hết hỗ trợ mã nguồn mở từ 30/06/2026, loại). Java 25 LTS (dùng được, nhưng chưa có lý do cần hơn 21).
- **Hành động**: cài JDK 21 trên máy phát triển và CI. Không bắt buộc ngay vì JDK 17 vẫn biên dịch được nếu bạn muốn bắt đầu sớm.

### R2. Frontend: Angular 22, ng-zorro-antd 22, Node

- **Decision**: Angular 22.x, TypeScript 6, ng-zorro-antd 22.x, Node.js 22 LTS bản mới nhất (tối thiểu 22.22.3).
- **Rationale (xác minh)**: Angular 22 bắt buộc TypeScript 6 và bỏ Node 20, mức tối thiểu 22.12. Hướng dẫn nâng cấp ng-zorro-antd 22 yêu cầu Node ≥ 22.22.3, hoặc ≥ 24.15.0, hoặc ≥ 26.0.0, và ng-zorro-antd giữ cùng số major với Angular (hỗ trợ Angular ^22.0.0).
- **Phát hiện quan trọng**: Node trên máy bạn là **22.18.0**, thấp hơn mức 22.22.3. Cần nâng Node trước khi tạo workspace Angular.
- **Alternatives**: giữ Angular 21 và ng-zorro 21 (loại vì thiết kế đã chốt 22).

### R3. PostgreSQL 19

- **Decision**: PostgreSQL 19, dùng bản minor mới nhất khi triển khai, container ở môi trường phát triển.
- **Rationale**: 19 đã GA ngày 19/11/2026 (xác minh), đúng với thiết kế.
- **Rủi ro**: bản major mới ra chưa đầy 1 tháng, các bản minor vá lỗi đầu đời chưa nhiều. **Giảm thiểu**: mọi mã chỉ dùng tính năng chuẩn từ PostgreSQL 16 trở lên (ràng buộc loại trừ theo khoảng ngày, `FOR UPDATE SKIP LOCKED`, JSONB), nên lùi về 18 được nếu gặp lỗi.
- **Alternatives**: PostgreSQL 18 (ổn định hơn, nhưng lệch thiết kế). Nếu môi trường sản xuất cần an toàn hơn, ghim 18 ở sản xuất và để 19 ở phát triển cho tới khi có bản minor đầu tiên.

### R4. Công cụ build backend

- **Decision**: Maven, một repo đa module (`backend/pom.xml` làm parent và quản lý phiên bản).
- **Rationale**: spring-boot-maven-plugin, Testcontainers và OWASP Dependency-Check đều là luồng quen thuộc, ít cấu hình. Một đội nhỏ không cần tính linh hoạt của Gradle.
- **Alternatives**: Gradle (nhanh hơn khi build tăng dần, nhưng thêm DSL phải học).

### R5. Cấu trúc workspace frontend

- **Decision**: một Angular workspace chuẩn (`ng`), hai ứng dụng `fe-noibo` và `fe-doitac`, hai thư viện `shared-ui` và `api-client`.
- **Rationale**: thiết kế yêu cầu build và triển khai riêng nhưng dùng chung thư viện. Angular CLI workspace đáp ứng đủ, không cần Nx cho 2 ứng dụng.
- **Alternatives**: Nx (cache build tốt hơn, nhưng thêm một lớp công cụ chưa cần).

## 2. Danh tính và phân quyền

### R6. Keycloak: một hay hai realm

- **Decision**: hai realm, `xnk-internal` cho nhân viên và `xnk-partner` cho đối tác. Backend là resource server nhiều issuer (chọn cấu hình theo `iss` của JWT).
- **Rationale**: đối tác là người ngoài tổ chức; tách realm cho phép chính sách mật khẩu, MFA, thời hạn phiên và giao diện đăng nhập riêng (FR-024), và một sự cố ở realm đối tác không lộ danh bạ nhân viên.
- **Alternatives**: một realm với hai client (đơn giản hơn, nhưng dùng chung người dùng, chính sách và nhật ký quản trị). Có thể chuyển sang phương án này nếu bạn ưu tiên đơn giản.
- **Cần bạn xác nhận**: chấp nhận cấu hình hai issuer.

### R7. Nơi lưu và cách các service lấy role, quyền, phạm vi

- **Decision**: `master-service` là nguồn duy nhất của role, permission và phạm vi. JWT chỉ mang `sub` và tên realm role. Mỗi service gọi `GET /internal/users/{sub}/access-context` ở master, lưu đệm trong Redis với TTL 3 phút, và xóa đệm khi nhận sự kiện `user.scope_changed`.
- **Rationale**: thiết kế yêu cầu phạm vi do backend tự quản lý và cache phân quyền sống ngắn (16.5). Đưa phạm vi vào JWT làm token phình to và lỗi thời tới hết hạn token. Sao chép phạm vi qua Kafka vào từng service thêm bảng và consumer mà không có lợi ích rõ so với cache ngắn.
- **Giảm thiểu rủi ro**: nếu master không trả lời, dùng bản cache cũ tối đa 10 phút, sau đó **từ chối** (fail closed) thay vì cho qua.
- **Alternatives**: phạm vi trong JWT (stale, nặng), bản sao qua Kafka (nhiều thành phần hơn).

### R8. Thực thi phạm vi ở tầng dữ liệu

- **Decision**: mỗi bảng nghiệp vụ mang sẵn các cột phạm vi (`branch_id`, `partner_id`, `currency`) và mọi repository nhận một `AccessContext` để sinh điều kiện lọc. Không dùng row-level security của PostgreSQL ở giai đoạn 1.
- **Rationale**: lọc ở tầng repository kiểm thử được bằng test phân quyền (spec SC-001), và dùng chung được cho truy vấn OpenSearch. Row-level security cần gắn biến phiên cho mỗi kết nối, phức tạp với connection pool.
- **Bổ sung**: một test kiến trúc (ArchUnit) cấm controller gọi repository trực tiếp và cấm repository nghiệp vụ bỏ qua `AccessContext`.
- **Alternatives**: row-level security (an toàn sâu hơn, để dành giai đoạn sau nếu cần).

### R9. Người lập không tự duyệt

- **Decision**: kiểm tra ở tầng service trong cùng transaction: `approver_id != submitted_by` và `!= created_by`, kèm ràng buộc `CHECK` ở cơ sở dữ liệu.
- **Rationale**: đáp ứng FR-012 và SC-002 ngay cả khi có lỗi ở một tầng.

## 3. Dữ liệu và sự kiện

### R10. Cách chuyển outbox lên Kafka

- **Decision**: relay dạng polling nằm trong thư viện `xnk-common`: đọc bảng `outbox_event` bằng `FOR UPDATE SKIP LOCKED`, gửi Kafka, đánh dấu đã gửi. Khóa phân vùng là `aggregateId` để giữ thứ tự theo đối tượng.
- **Rationale**: không cần thêm Kafka Connect và Debezium để vận hành. Độ trễ vài trăm mili giây đủ cho SC-010 (thông báo trong 1 phút).
- **Alternatives**: Debezium CDC (độ trễ thấp hơn, nhưng thêm thành phần vận hành).

### R11. Hợp đồng sự kiện

- **Decision**: mỗi service ghi vào một topic riêng (`xnk.<service>.v1`), phong bì chung gồm `eventId`, `eventType`, `occurredAt`, `aggregateType`, `aggregateId`, `traceId`, `actor`, `payload`. Topic lỗi `<topic>.<group>.dlt`. Chi tiết ở [contracts/events.md](./contracts/events.md).
- **Rationale**: một topic cho mỗi nhà phát hành giữ thứ tự theo khóa và ít topic để vận hành. Consumer lọc theo `eventType`.
- **Kiểm toán**: mọi thay đổi nghiệp vụ và lượt truy cập chứng từ phát thêm sự kiện `audit.entry` trong cùng transaction (outbox), do `platform-service` ghi vào `audit_log`. Cách này đảm bảo FR-030 và FR-031 mà không cần mỗi service gọi trực tiếp sang audit.

### R12. Tiền và làm tròn

- **Decision**: `BigDecimal` trong Java, cột `NUMERIC(19,4)` cho số tiền và `NUMERIC(19,8)` cho tỷ giá. Đồng tiền gốc để quy đổi là **VND** (giả định). Số chữ số thập phân theo từng đồng tiền (VND 0, USD 2, JPY 0...) lấy từ bảng `currency`; làm tròn `HALF_UP` ở thời điểm ghi sổ, không làm tròn ở bước trung gian.
- **Rationale**: FR-018 yêu cầu số chính xác. VND là đồng tiền gốc hợp lý cho doanh nghiệp tại Việt Nam, chốt lại ở mục Giả định.

### R13. Nguồn tỷ giá

- **Decision**: giao diện nhà cung cấp tỷ giá (`ExchangeRateProvider`). Bản đầu có hai adapter: nhập tay và tải tệp CSV. Adapter ngân hàng hoặc nhà cung cấp dữ liệu thêm sau khi nghiệp vụ chọn nguồn.
- **Rationale**: spec chưa chốt nguồn (Assumptions) và việc chọn nguồn là quyết định kinh doanh. Thiết kế nhà cung cấp cắm được giúp không chặn tiến độ. Khi nguồn lỗi, job không ghi tỷ giá rỗng mà phát cảnh báo và giữ tỷ giá ngày gần nhất được đánh dấu "mang sang".
- **Giả định**: tỷ giá mang sang từ ngày trước được dùng cho ngày nghỉ, kèm cảnh báo hiển thị.

### R14. Biểu thuế có ngày hiệu lực

- **Decision**: bảng `tax_rate(hs_code, tax_type, rate, effective_from, effective_to)` có ràng buộc loại trừ (`EXCLUDE USING gist` trên khoảng ngày) để không chồng lấn. Thuế **ước tính khi duyệt đơn** theo ngày đơn và **chốt khi lô hàng sang trạng thái thông quan** theo ngày đó.
- **Rationale**: FR-021 yêu cầu áp biểu đúng theo ngày. Ràng buộc ở cơ sở dữ liệu ngăn lỗi nhập liệu. Mỗi lần tính lưu `tax_rate_id` để truy vết, nên biểu thuế đổi sau này không làm thay đổi kết quả đã chốt.
- **Giả định (cần xác nhận với kế toán)**: ngày áp dụng thuế là ngày thông quan; nếu thực tế là ngày đăng ký tờ khai thì đổi một trường cấu hình.

### R15. Tính nhất quán dữ liệu giữa các service

- **Decision**: mỗi service giữ **bản sao tối thiểu** (id, mã, tên hiển thị, `branch_id`, `partner_id`, `currency`) của thực thể nó cần tham chiếu, cập nhật qua sự kiện. Dữ liệu hiển thị đầy đủ lấy qua REST nội bộ có timeout và circuit breaker (Resilience4j).
- **Rationale**: các service lọc theo phạm vi mà không phải gọi service khác ở mỗi truy vấn; ranh giới schema được giữ (thiết kế mục 6).

### R16. Tìm kiếm và phạm vi

- **Decision**: chỉ mục OpenSearch cho đơn hàng, chứng từ, đối tác. Mỗi tài liệu mang `branchId`, `partnerId`, `currency`; mọi truy vấn tìm kiếm tự thêm bộ lọc theo `AccessContext`. Chỉ mục dựng lại được từ PostgreSQL bằng job `reindex-opensearch`.
- **Rationale**: FR-026 yêu cầu kết quả luôn nằm trong phạm vi. Bộ lọc nằm trong một lớp truy vấn duy nhất để không bị bỏ sót.

### R17. Idempotency

- **Decision**: bảng `idempotency_key(key, user_id, request_hash, response, expires_at)` trong từng service, TTL 24 giờ. Cùng khóa và cùng nội dung trả lại kết quả cũ; cùng khóa khác nội dung trả 422.
- **Rationale**: FR-010. Đặt trong `xnk-common` để các service dùng chung.

## 4. Tệp và chứng từ

### R18. Lưu trữ tệp và tải xuống

- **Decision**: tệp lưu ở MinIO, cơ sở dữ liệu chỉ giữ `object_key`, `sha256`, kích thước. Tải xuống qua URL ký trước (presigned) có hiệu lực 60 giây, chỉ cấp sau khi kiểm tra quyền và phạm vi, và mỗi lần cấp ghi một `audit.entry` loại ACCESS.
- **Rationale**: backend không phải truyền tệp lớn, nhưng vẫn kiểm soát và ghi log mọi lượt tải (FR-031).

### R19. Quét mã độc

- **Decision**: ClamAV chạy trong Docker Compose từ cột mốc có chứng từ. Tệp tải lên vào khu vực tạm với `scan_status = PENDING`, chỉ chuyển thành `CLEAN` và cho phép nộp chứng từ sau khi quét xong.
- **Mâu thuẫn cần ghi nhận**: tài liệu thiết kế (16.2) để ClamAV ở "giai đoạn 2", còn spec FR-014 yêu cầu quét **trước khi chấp nhận tệp**. Plan theo spec: đưa quét vào giai đoạn 1, ở cột mốc M3. Nếu bạn muốn hoãn, cần sửa FR-014.
- **Giới hạn tệp**: tối đa 20 MB, chỉ PDF, XLSX, ảnh; kiểm tra bằng nội dung tệp (magic bytes) chứ không chỉ phần mở rộng.

### R20. Quy trình duyệt chứng từ

- **Decision**: máy trạng thái viết bằng mã (enum cùng bảng chuyển hợp lệ), không dùng công cụ BPM.
- **Rationale**: chỉ có vài trạng thái và một luồng duyệt; công cụ quy trình là quá mức cần thiết. Lịch sử mỗi lần chuyển lưu ở `document_status_history`.

## 5. Xử lý nền, thời gian thực, quan sát

### R21. Job nền không chạy trùng

- **Decision**: Spring Batch cho job có điểm dừng lại được (nhập đơn, xuất báo cáo, tính lại công nợ) và ShedLock (khóa trong PostgreSQL) cho job theo lịch để chỉ một instance chạy tại một thời điểm.
- **Rationale**: FR-037, và thiết kế yêu cầu chạy nhiều instance phía sau Nginx.

### R22. Thông báo thời gian thực

- **Decision**: WebSocket (giao thức STOMP) từ `platform-service`, xác thực bằng JWT ở bước kết nối; Nginx cấu hình nâng cấp kết nối. Khi nhiều instance, dùng Redis pub/sub để phát tới đúng phiên.
- **Rationale**: thiết kế chọn WebSocket. Email gửi qua SMTP cấu hình được (MailHog ở môi trường phát triển).
- **Alternatives**: Server-Sent Events (đơn giản hơn, một chiều là đủ cho thông báo). Có thể đổi nếu WebSocket gây khó khăn khi triển khai.

### R23. Giới hạn tần suất

- **Decision**: hai tầng. Nginx `limit_req` theo IP. Spring dùng Bucket4j với bộ đếm Redis, khóa theo người dùng hoặc API key đối tác, cấu hình theo nhóm endpoint trong YAML. Vượt ngưỡng trả HTTP 429 kèm `Retry-After` và `X-RateLimit-Remaining`.
- **Giả định**: ngưỡng ban đầu (đăng nhập 5 lần sai mỗi phút mỗi IP, API thường 20 req/s mỗi IP, nhập đơn tối đa 2 job đồng thời mỗi người dùng) lấy từ thiết kế 16.1, cần xác nhận khi có số liệu thực.

### R24. Quan sát

- **Decision**: Micrometer và Actuator cho Prometheus; OpenTelemetry Java agent cho trace; log JSON có `traceId` đẩy vào Loki qua Grafana Alloy; bộ dashboard Grafana lưu dạng JSON trong `deploy/grafana`. Tên cảnh báo: lag Kafka, job batch lỗi, tỷ giá không cập nhật, đăng nhập thất bại tăng.
- **Rationale**: đúng thiết kế mục 11, không thêm công cụ.

### R25. Đa ngôn ngữ

- **Decision**: i18n tích hợp sẵn của Angular, build riêng từng ngôn ngữ (`/vi/` và `/en/`), Nginx chọn theo cookie hoặc `Accept-Language`. Backend trả thông báo theo `Accept-Language` qua `MessageSource`. `fe-doitac` build cả hai ngôn ngữ nhưng mặc định tiếng Anh.
- **Đánh đổi**: đổi ngôn ngữ phải tải lại trang. Nếu cần đổi tức thì, chuyển sang thư viện dịch lúc chạy (Transloco); chi phí chuyển còn thấp nếu giữ khóa dịch gọn từ đầu.

### R26. Thời gian

- **Decision**: cột `TIMESTAMPTZ` lưu UTC; mỗi chi nhánh có `timezone`; ngày hiệu lực của tỷ giá và thuế là kiểu `DATE` tính theo `Asia/Ho_Chi_Minh`.

## 6. Kiểm thử và chất lượng

### R27. Chiến lược kiểm thử

- **Decision**: JUnit 5 và Testcontainers (PostgreSQL, Kafka, Redis, OpenSearch, MinIO, Keycloak) cho test tích hợp; một **ma trận test phân quyền** sinh từ [contracts/permissions.md](./contracts/permissions.md) (mỗi role × thao tác × phạm vi, kiểm cả trường hợp bị từ chối); test hợp đồng sự kiện (JSON Schema); ArchUnit cho ranh giới; Vitest cho Angular; Playwright cho ba luồng chính (tạo đơn, lập và duyệt chứng từ, đăng nhập đối tác).
- **Rationale**: SC-001, SC-002 và SC-008 đều là tiêu chí "không có ngoại lệ" nên cần test sinh tự động từ ma trận chứ không viết tay từng ca.
- **Test-first**: áp dụng cho logic phân quyền, tính thuế, quy đổi tỷ giá và máy trạng thái.

### R28. API và client

- **Decision**: contract-first. Tệp OpenAPI trong [contracts/openapi](./contracts/openapi) là nguồn chân lý; backend kiểm tra khớp bằng test hợp đồng; Angular sinh client từ các tệp này bằng OpenAPI Generator (`typescript-angular`).
- **Đường dẫn**: mỗi service phục vụ tại `/api/<service>/v1/...` (ví dụ `/api/trade/v1/orders`). Nginx chuyển tiếp nguyên đường dẫn, không viết lại. Cách này kết hợp quy ước `/api/master/` của mục 6 và phiên bản hóa `/v1` của mục 16.4 trong thiết kế.
- **Lỗi**: RFC 9457 Problem Details cho mọi lỗi.

### R29. Bảo mật chuỗi cung ứng

- **Decision**: OWASP Dependency-Check cho Maven, `npm audit` cho frontend, Dependabot hoặc Renovate để nâng phiên bản; chạy trong GitHub Actions và chặn khi có lỗ hổng mức cao trở lên.

## 7. Quy mô và hạ tầng (giả định)

### R30. Quy mô ban đầu

- **Giả định lập kế hoạch (cần xác nhận)**: tối đa 10 chi nhánh, 200 người dùng nội bộ, 100 tài khoản đối tác, 50 người dùng đồng thời, khoảng 2.000 đơn mỗi tháng, tệp chứng từ khoảng 50 GB mỗi năm.
- **Hệ quả**: một cụm PostgreSQL, một broker Kafka một nút ở phát triển và ba nút ở sản xuất, một nút OpenSearch ở phát triển; mỗi service chạy tối thiểu 2 instance ở sản xuất. Quy mô này không đòi hỏi phân vùng bảng hay đọc từ bản sao.
- **Môi trường chạy**: Docker Compose cho phát triển trên Windows 11. Môi trường sản xuất (máy cá nhân, VPS hay đám mây) chưa chốt; plan chỉ giả định Linux container và để tên miền, thư mục dữ liệu, bí mật qua biến môi trường để chuyển được sang nền tảng khác.

### R31. Sao lưu và khôi phục

- **Decision**: `pg_dump` hằng ngày cộng lưu trữ WAL để khôi phục theo thời điểm; MinIO sao chép hoặc đồng bộ định kỳ ra nơi khác; kịch bản khôi phục được chạy thử hằng tháng. Mục tiêu RPO 24 giờ và RTO 4 giờ vẫn là **đề xuất ban đầu**; nếu cần RPO nhỏ hơn thì WAL archiving đã sẵn cơ sở.

## 8. Điểm còn mở sau nghiên cứu

| # | Điểm | Ảnh hưởng | Cách xử lý trong plan |
|---|------|-----------|----------------------|
| 1 | Hai realm Keycloak hay một | Cấu hình đăng nhập | Chọn hai realm, chờ bạn xác nhận (R6) |
| 2 | Nâng Node lên ≥ 22.22.3 và cài JDK 21 | Không dựng được frontend nếu thiếu | Nêu trong quickstart, việc đầu tiên của cột mốc M0 |
| 3 | Quét mã độc trước hay sau giai đoạn 1 | Mâu thuẫn spec và thiết kế | Plan theo spec (R19) |
| 4 | Ngày áp thuế: ngày thông quan hay ngày tờ khai | Kết quả tính thuế | Giả định ngày thông quan, đổi bằng cấu hình (R14) |
| 5 | Nguồn tỷ giá, nguồn biểu thuế | Adapter đầu tiên | Giao diện cắm được, bản đầu nhập tay và CSV (R13) |
| 6 | Quy mô, môi trường sản xuất | Cấu hình hạ tầng | Dùng giả định R30, chốt trước cột mốc M6 |
| 7 | PostgreSQL 19 mới phát hành | Rủi ro lỗi đầu đời | Chỉ dùng tính năng chuẩn, lùi 18 được (R3) |
