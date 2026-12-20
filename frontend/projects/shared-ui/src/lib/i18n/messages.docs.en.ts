/**
 * Bản dịch tiếng Anh cho trang Tài liệu hệ thống (fe-noibo, mục Quản trị). Khóa là chuỗi tiếng Việt gốc,
 * với thực thể HTML đã giải mã (ví dụ "/api/<service>"). Tên lệnh, đường dẫn, tên bảng và tên biến giữ nguyên.
 */
export const EN_DOCS_MESSAGES: Readonly<Record<string, string>> = {
  'Trình duyệt': 'Browser',
  'Angular gắn Bearer': 'Angular attaches the Bearer',
  'token vào mỗi yêu cầu': 'token to each request',
  'Sau khi đăng nhập PKCE, authInterceptor gắn token vào mọi yêu cầu /api/*':
    'After PKCE sign-in, authInterceptor attaches the token to every /api/* request',
  'định tuyến /api/<service>': 'routes /api/<service>',
  'Giữ nguyên đường dẫn, chặn /internal, giới hạn theo IP':
    'Keeps the path, blocks /internal, rate-limits by IP',
  'Kiểm tra JWT (JWKS)': 'Validates JWT (JWKS)',
  'rồi kiểm tra quyền': 'then checks permissions',
  'Resource server chọn issuer theo claim iss; quyền lấy từ access-context, không nằm trong token':
    'The resource server picks the issuer from the iss claim; permissions come from access-context, not from the token',
  'Đệm Redis 3 phút': 'Redis cache 3 min',
  'hết hạn thì hỏi master': 'on expiry, ask master',
  'GET /internal/users/{sub}/access-context ở master; nếu master không phản hồi, dùng đệm tối đa 10 phút rồi từ chối':
    'GET /internal/users/{sub}/access-context on master; if master does not respond, use the cache for up to 10 min, then reject',
  'Schema của service': 'Service schema',
  'ghi trong giao dịch': 'written in a transaction',
  'Mỗi service có role và schema riêng; truy cập schema khác bị từ chối ở tầng DB':
    'Each service has its own role and schema; access to another schema is rejected at the DB layer',
  'Phản hồi': 'Response',
  'JSON hoặc problem details': 'JSON or problem details',
  'POST cần Idempotency-Key': 'POST needs an Idempotency-Key',
  'Lỗi theo chuẩn problem details; các POST tạo mới bắt buộc Idempotency-Key':
    'Errors follow the problem details standard; create POSTs require an Idempotency-Key',
  'Ghi nghiệp vụ': 'Business write',
  'cùng một giao dịch': 'in the same transaction',
  'Bảng nghiệp vụ và outbox_event được ghi trong một transaction, nên không mất sự kiện':
    'The business table and outbox_event are written in one transaction, so no event is lost',
  'LOCKED, gửi lên Kafka': 'LOCKED, sent to Kafka',
  'OutboxScheduler đọc outbox, gửi Kafka rồi đánh dấu đã gửi; độ trễ thường vài trăm mili giây':
    'OutboxScheduler reads the outbox, sends to Kafka, then marks it sent; latency is usually a few hundred milliseconds',
  'Khóa = aggregateId': 'Key = aggregateId',
  'giữ sự kiện 7 ngày': 'keeps events for 7 days',
  'Thứ tự được đảm bảo trong cùng một aggregateId; topic xnk.<service>.v1':
    'Order is guaranteed within the same aggregateId; topic xnk.<service>.v1',
  'xử lý trùng an toàn': 'duplicate-safe processing',
  'Ghi processed_event cùng transaction với tác động, nên xử lý lại không sai số liệu':
    'processed_event is written in the same transaction as the effect, so reprocessing does not corrupt figures',
  'bản sao, công nợ': 'copies, receivables',
  'chỉ mục, thông báo': 'index, notifications',
  'Platform cập nhật OpenSearch và gửi thông báo WebSocket, email theo tùy chọn người dùng':
    'Platform updates OpenSearch and sends WebSocket notifications and emails according to user preferences',
  'rồi chuyển sang DLT': 'then moves to the DLT',
  'Bốn lần thử lại trước khi đưa bản ghi sang <topic>.<group>.dlt':
    'Four retries before the record is moved to <topic>.<group>.dlt',
  'Hết lần thử': 'Retries exhausted',
  'chuyển sang': 'moves to',
  'Xử lý theo sổ tay vận hành, mục 1 (topic *.dlt)':
    'Handle per the operations runbook, section 1 (topic *.dlt)',
  'khóa trong PostgreSQL': 'lock in PostgreSQL',
  'một instance chạy': 'one instance runs',
  'Khóa phân tán để job theo lịch chỉ chạy trên một instance tại một thời điểm':
    'A distributed lock so a scheduled job runs on only one instance at a time',
  'Đồng bộ tỷ giá': 'Exchange rate sync',
  'finance, 09:00 hằng ngày': 'finance, daily at 09:00',
  'ExchangeRateSyncJob, lịch 09:00 theo múi giờ Việt Nam':
    'ExchangeRateSyncJob, scheduled 09:00 Vietnam time',
  'Đánh giá lại công nợ': 'Receivables revaluation',
  'finance, 01:00 hằng ngày': 'finance, daily at 01:00',
  'công nợ ngoại tệ': 'foreign-currency receivables',
  'ArApRevaluationJob, lịch 01:00 hằng ngày': 'ArApRevaluationJob, scheduled daily at 01:00',
  'Quét tệp chờ': 'Scan pending files',
  'logistics, mỗi 5 giây': 'logistics, every 5 seconds',
  'khóa tối đa 5 phút': 'lock for up to 5 min',
  'Quét tệp PENDING qua ClamAV; chỉ chuyển CLEAN mới được nộp chứng từ':
    'Scan PENDING files with ClamAV; only CLEAN files can be submitted as documents',
  'Công nghệ, cách các phần liên kết với nhau và cách vận hành. Dành cho quản trị viên.':
    'Technology, how the parts connect, and how to operate them. For administrators.',
  'Chọn tài liệu': 'Choose a document',
  'Giao diện (UI)': 'User interface (UI)',
  'Hệ thống': 'System',
  'Chạy local (CMD)': 'Run locally (CMD)',
  '1. Tổng quan': '1. Overview',
  'Ứng dụng': 'Applications',
  'Cổng đối tác (doitac.localhost): chỉ xem đơn hàng và chứng từ của chính đối tác.':
    'Partner portal (doitac.localhost): partners can only view their own orders and documents.',
  'Thư viện': 'Libraries',
  'Mã TypeScript sinh từ OpenAPI của các service. Không sửa tay.':
    'TypeScript code generated from the services OpenAPI. Do not edit by hand.',
  '2. Sơ đồ liên kết': '2. Connection diagram',
  'Nhân viên và đối tác': 'Staff and partners',
  'TLS, giới hạn tần suất, chặn /internal': 'TLS, rate limits, blocks /internal',
  'Dịch vụ Spring Boot': 'Spring Boot services',
  '/api/<service> · :8081 đến :8085 · WebSocket /api/platform/v1/ws':
    '/api/<service> · :8081 to :8085 · WebSocket /api/platform/v1/ws',
  'Hạ tầng': 'Infrastructure',
  'Gọi /api/* và WebSocket qua Nginx, không gọi thẳng service':
    'Calls /api/* and WebSocket go through Nginx, never directly to a service',
  'Hai realm: xnk-internal, xnk-partner. Đăng nhập OIDC PKCE bằng redirect':
    'Two realms: xnk-internal, xnk-partner. OIDC PKCE sign-in by redirect',
  'Cách các phần liên kết': 'How the parts connect',
  'Mọi lời gọi là': 'Every call is',
  Lớp: 'Layer',
  '(sinh từ OpenAPI) và các': '(generated from OpenAPI) and the',
  'Đăng nhập đi qua Keycloak bằng redirect. Sau khi có token,':
    'Sign-in goes through Keycloak by redirect. Once a token is obtained,',
  'gắn Bearer vào mọi yêu cầu.': 'Bearer is attached to every request.',
  'Thông báo realtime đi qua WebSocket của platform-service.':
    'Real-time notifications go through the platform-service WebSocket.',
  '3. Công nghệ': '3. Technology',
  'Phiên bản lấy từ package.json và angular.json.':
    'Versions come from package.json and angular.json.',
  'Công nghệ': 'Technology',
  'Dùng để làm gì': 'What it is used for',
  'Ứng dụng một trang, router, form, HttpClient, build bằng @angular/build':
    'Single-page app, router, forms, HttpClient, built with @angular/build',
  'Kiểu cho DTO từ backend và mã giao diện': 'Types for backend DTOs and client code',
  'Thành phần': 'Component',
  'Nền tảng UI': 'UI foundation',
  'Overlay và primitive cho ng-zorro': 'Overlays and primitives for ng-zorro',
  'Luồng dữ liệu, toSignal, hủy đăng ký khi rời trang':
    'Data flow, toSignal, unsubscribes when leaving the page',
  'Định kiểu': 'Styling',
  'SCSS và CSS variables': 'SCSS and CSS variables',
  'Theme chung ở shared-ui/src/styles/_theme.scss':
    'Shared theme in shared-ui/src/styles/_theme.scss',
  Chữ: 'Typography',
  'Font nạp cục bộ, hỗ trợ tiếng Việt': 'Locally loaded fonts with Vietnamese support',
  'Đa ngôn ngữ': 'Multilingual',
  'Build theo ngôn ngữ, đường dẫn /vi/ và /en/': 'Built per language, paths /vi/ and /en/',
  'Menu bên': 'Side menu',
  'Menu thanh bên trong shared-ui': 'Side menu inside shared-ui',
  'Sinh projects/api-client từ contracts/openapi':
    'Generates projects/api-client from contracts/openapi',
  'Cài trong shared-ui/src/lib/auth': 'Lives in shared-ui/src/lib/auth',
  'WebSocket và khung STOMP': 'WebSocket and STOMP framing',
  'Nhận thông báo': 'Receives notifications',
  'Kiểm thử': 'Testing',
  'Unit test logic và service; e2e theo user story':
    'Unit tests for logic and services; e2e per user story',
  'Định dạng': 'Formatting',
  'Cấu hình trong .prettierrc và .editorconfig': 'Configured in .prettierrc and .editorconfig',
  'Chuyển /api/<service> sang localhost:8081 đến 8085':
    'Maps /api/<service> to localhost:8081 to 8085',
  '4. Hai ứng dụng': '4. Two applications',
  'Cùng khung kỹ thuật, khác realm, menu và quyền hiển thị.':
    'Same technical stack, different realm, menu and visible permissions.',
  'Đối tượng': 'Audience',
  'Nhân viên trong tổ chức': 'Staff in the organization',
  'Nhà cung cấp, khách hàng nước ngoài': 'Suppliers, foreign customers',
  'Máy chủ ảo': 'Virtual machine',
  'Ngôn ngữ mặc định': 'Default language',
  'Tiếng Anh': 'English',
  'Nhóm: Nghiệp vụ, Quản lý, Danh mục, Quản trị':
    'Groups: Operations, Management, Catalog, Administration',
  'Tổng quan, Đơn hàng, Chứng từ': 'Overview, Orders, Documents',
  'Lưu ý:': 'Note:',
  'cổng đối tác không có quản trị, danh mục, duyệt hay công nợ nội bộ.':
    'the partner portal has no administration, catalog, approvals or internal receivables.',
  '5. Luồng một màn hình': '5. Flow of one screen',
  'Ví dụ: mở màn Hợp đồng trong fe-noibo.': 'Example: opening the Contracts screen in fe-noibo.',
  'Router kiểm tra đăng nhập': 'Router checks sign-in',
  'Router kiểm tra quyền': 'Router checks permissions',
  'Tải lười module': 'Lazy-loads the module',
  'loadComponent chỉ tải màn hình khi cần, bundle ban đầu nhỏ.':
    'loadComponent loads the screen only when needed, keeping the initial bundle small.',
  'Component gọi service': 'Component calls a service',
  'Component gọi service của màn hình, không gọi HttpClient trực tiếp.':
    'The component calls the screen service, never HttpClient directly.',
  'Interceptor xử lý yêu cầu': 'Interceptor handles the request',
  'problemDetails, idempotency key, thử lại khi 429, rồi gắn token.':
    'problemDetails, idempotency key, retry on 429, then attaches the token.',
  'Nginx và service': 'Nginx and the service',
  'Hiển thị': 'Display',
  'Dữ liệu vào signal hoặc observable, bảng hiển thị kết quả.':
    'Data goes into a signal or observable, and the table shows the result.',
  'Quy tắc:': 'Rule:',
  '6. Đăng nhập và quyền': '6. Sign-in and permissions',
  'Phân quyền': 'Authorization',
  'Token chỉ mang danh tính': 'The token carries identity only',
  'Địa chỉ Keycloak lấy từ thẻ meta xnk-auth-base trong index.html.':
    'The Keycloak address comes from the xnk-auth-base meta tag in index.html.',
  '7. Dữ liệu và chế độ mẫu': '7. Data and sample mode',
  'Mỗi lớp dữ liệu có hai cài đặt: gọi API thật, hoặc dữ liệu mẫu trong bộ nhớ.':
    'Each data layer has two settings: call the real API, or use in-memory sample data.',
  'Thẻ meta trong index.html': 'Meta tag in index.html',
  'Tác dụng': 'Effect',
  'api (mặc định)': 'api (default)',
  'Gọi backend qua api-client': 'Calls the backend through api-client',
  'Dữ liệu mẫu trong bộ nhớ, chạy không cần backend':
    'In-memory sample data, runs without a backend',
  'Điểm đăng nhập OIDC': 'OIDC sign-in endpoint',
  '8. Bản đồ màn hình': '8. Screen map',
  'Lấy từ app.routes.ts của từng ứng dụng.': 'Taken from each application app.routes.ts.',
  'Quyền chính': 'Main permissions',
  'Chứng từ, lô hàng, kho': 'Documents, shipments, warehouse',
  'Công nợ, tỷ giá, mã HS, báo cáo': 'Receivables, exchange rates, HS codes, reports',
  'Theo từng màn': 'Per screen',
  'Theo phạm vi': 'By scope',
  '9. Quy ước giao diện': '9. Interface conventions',
  Chính: 'Primary',
  Mực: 'Ink',
  'Nút chính, mục đang chọn, chữ.': 'Primary buttons, selected items, text.',
  'Xanh cảng': 'Port blue',
  'Đã duyệt, liên kết, focus.': 'Approved, links, focus.',
  'Chú ý': 'Attention',
  'Hổ phách': 'Amber',
  'Chờ duyệt, cần chú ý.': 'Awaiting approval, needs attention.',
  Đỏ: 'Red',
  'Từ chối, lỗi.': 'Rejected, error.',
  'Trạng thái luôn có chữ đi kèm màu.': 'Statuses always come with text next to the color.',
  'Không dùng màu một mình để báo trạng thái.': 'Color alone is never used to show status.',
  'Khoảng cách theo bội số 4, cỡ chữ theo thang --xnk-text-*.':
    'Spacing in multiples of 4, text sizes from the --xnk-text-* scale.',
  'Đổi màu, font, khoảng cách ở _theme.scss, không hard-code trong component.':
    'Change colors, fonts and spacing in _theme.scss, never hard-coded in components.',
  'Logic thuần tách vào file *.logic.ts để kiểm thử bằng Vitest.':
    'Pure logic goes into *.logic.ts files to be tested with Vitest.',
  'Mọi chữ hiển thị đi qua i18n.': 'All visible text goes through i18n.',
  '10. Chạy và kiểm thử': '10. Running and testing',
  'Chạy từ thư mục frontend.': 'Run from the frontend folder.',
  'Không sửa tay': 'Do not edit by hand',
  'projects/api-client. Sửa contract OpenAPI rồi sinh lại.':
    'projects/api-client. Edit the OpenAPI contract, then regenerate.',
  '11. Cấu trúc thư mục': '11. Folder structure',
  'Sơ đồ kết nối các service': 'Service connection diagram',
  'Sơ đồ kết nối: trình duyệt qua Nginx tới năm service Spring Boot, và các service tới PostgreSQL, Kafka, Redis, OpenSearch, MinIO, ClamAV, SMTP':
    'Connection diagram: the browser reaches five Spring Boot services through Nginx, and the services reach PostgreSQL, Kafka, Redis, OpenSearch, MinIO, ClamAV, SMTP',
  'chặn /internal': 'blocks /internal',
  'OIDC PKCE (đăng nhập)': 'OIDC PKCE (sign-in)',
  'Đối tác, danh mục, quyền': 'Partners, catalog, permissions',
  'User đồng bộ từ Keycloak': 'Users synced from Keycloak',
  'Hợp đồng, đơn hàng': 'Contracts, orders',
  'Nhập đơn từ XLSX': 'Import orders from XLSX',
  'Quét tệp bằng ClamAV': 'Scan files with ClamAV',
  'Công nợ, thuế, tỷ giá': 'Receivables, tax, exchange rates',
  'Thông báo, audit, tìm kiếm': 'Notifications, audit, search',
  'Gửi email qua SMTP': 'Sends email over SMTP',
  '/api/<service>/... giữ nguyên đường dẫn': '/api/<service>/... keeps the path',
  'đệm quyền, giới hạn': 'permission cache, limits',
  'chỉ mục tìm kiếm': 'search index',
  'tệp chứng từ': 'document files',
  'quét mã độc': 'malware scan',
  'email thông báo': 'notification emails',
  'Gọi hoặc ghi trực tiếp': 'Direct call or write',
  'Đệm (Redis)': 'Cache (Redis)',
  'Đăng nhập OIDC': 'OIDC sign-in',
  'Luồng sự kiện Kafka': 'Kafka event flow',
  'Nhà phát': 'Producer',
  'Nơi tiêu thụ': 'Consumers',
  'trade, logistics, finance (bản sao tham chiếu)': 'trade, logistics, finance (reference copies)',
  'logistics, finance, platform (ví dụ order.approved)':
    'logistics, finance, platform (e.g. order.approved)',
  'trade, finance (trạng thái lô hàng), platform': 'trade, finance (shipment status), platform',
  'platform (thanh toán, tỷ giá)': 'platform (payments, exchange rates)',
  'Cả năm service': 'All five services',
  'platform ghi vào audit_log': 'platform writes to audit_log',
  'Luồng chạy của hệ thống': 'System runtime flow',
  'Luồng chạy: yêu cầu HTTP qua Nginx tới service, ghi outbox, Kafka, consumer, thử lại rồi DLT, và job theo lịch':
    'Runtime flow: HTTP request through Nginx to a service, outbox write, Kafka, consumer, retry then DLT, and scheduled jobs',
  'ĐỒNG BỘ (HTTP)': 'SYNCHRONOUS (HTTP)',
  'thành công': 'success',
  'đang thử lại': 'retrying',
  'lỗi, vào DLT': 'error, goes to DLT',
  'chưa xảy ra trong luồng này': 'does not happen in this flow',
  '1. Kiến trúc tổng quan': '1. Architecture overview',
  'TLS, limit_req, định tuyến /api/<service>': 'TLS, limit_req, routing /api/<service>',
  'Mỗi service là một ứng dụng Spring Boot riêng, có schema PostgreSQL và role DB riêng.':
    'Each service is a separate Spring Boot application with its own PostgreSQL schema and DB role.',
  '2. Các service backend': '2. Backend services',
  Cổng: 'Port',
  'Trách nhiệm chính': 'Main responsibility',
  'Người dùng, role, phạm vi, đối tác, chi nhánh, sản phẩm, mã HS, biểu thuế':
    'Users, roles, scopes, partners, branches, products, HS codes, tax schedules',
  'Hợp đồng, Incoterms, đơn hàng nhập và xuất, nhập đơn từ XLSX':
    'Contracts, Incoterms, import and export orders, importing orders from XLSX',
  'Chứng từ có quy trình duyệt, lô hàng, container, kho, quét mã độc tệp':
    'Documents with an approval workflow, shipments, containers, warehouse, file malware scan',
  'Công nợ, thuế ước tính, tỷ giá, đối chiếu thanh toán, đánh giá lại ngoại tệ':
    'Receivables, estimated tax, exchange rates, payment reconciliation, foreign-currency revaluation',
  'Tìm kiếm (OpenSearch), thông báo realtime và email, audit_log, dựng lại chỉ mục':
    'Search (OpenSearch), real-time notifications and email, audit_log, index rebuild',
  '(thư viện)': '(library)',
  '(không)': '(none)',
  'Bảo mật, phân quyền, outbox, lỗi Kafka, job nền, giới hạn tần suất':
    'Security, authorization, outbox, Kafka errors, background jobs, rate limits',
  'Ví dụ sự kiện:': 'Event example:',
  '3. Công nghệ backend': '3. Backend technology',
  'Spring Security OAuth2 Resource Server, nhiều issuer (hai realm)':
    'Spring Security OAuth2 Resource Server, multiple issuers (two realms)',
  'Dữ liệu': 'Data',
  'Đệm và giới hạn': 'Cache and limits',
  'Redis (cache quyền, pub/sub, khóa), Bucket4j, Resilience4j':
    'Redis (permission cache, pub/sub, locks), Bucket4j, Resilience4j',
  'Sự kiện': 'Events',
  'Spring Kafka, outbox polling với FOR UPDATE SKIP LOCKED':
    'Spring Kafka, outbox polling with FOR UPDATE SKIP LOCKED',
  'Job theo lịch': 'Scheduled jobs',
  'ShedLock (khóa trong PostgreSQL)': 'ShedLock (lock in PostgreSQL)',
  Tệp: 'Files',
  'MinIO, ClamAV, kiểm tra magic bytes, URL ký trước':
    'MinIO, ClamAV, magic byte checks, presigned URLs',
  'Realtime và email': 'Real-time and email',
  'Tài liệu API': 'API docs',
  'Quan sát': 'Observability',
  '4. Hạ tầng phát triển': '4. Development infrastructure',
  'File deploy/docker-compose.yml dựng các thành phần sau. Cổng chỉ bind vào 127.0.0.1.':
    'The file deploy/docker-compose.yml starts the following components. Ports are bound to 127.0.0.1 only.',
  'Ảnh hoặc phiên bản': 'Image or version',
  'Kafka (KRaft, một nút)': 'Kafka (KRaft, single node)',
  'OpenSearch (chỉ phát triển)': 'OpenSearch (development only)',
  'đặt qua MINIO_IMAGE trong deploy/.env': 'set via MINIO_IMAGE in deploy/.env',
  'Quan sát:': 'Observability:',
  '5. Đăng nhập và phân quyền': '5. Sign-in and authorization',
  'Giao diện dùng OIDC Authorization Code + PKCE (S256).':
    'The UI uses OIDC Authorization Code + PKCE (S256).',
  'JWT chỉ mang sub và realm role. Quyền, role và phạm vi không nằm trong token.':
    'The JWT carries only sub and realm roles. Permissions, roles and scopes are not in the token.',
  '6. Cấu trúc repo': '6. Repository structure',
  '7. Khởi động nhanh': '7. Quick start',
  'Kiểm tra công cụ': 'Check tools',
  'Tạo deploy/.env và khởi động hạ tầng': 'Create deploy/.env and start the infrastructure',
  'Chạy backend': 'Run the backend',
  ', rồi chạy': ', then run',
  'Chạy giao diện': 'Run the UI',
  '8. Kiểm thử và CI': '8. Testing and CI',
  'Phạm vi': 'Scope',
  Lệnh: 'Command',
  'Backend (cần Docker)': 'Backend (needs Docker)',
  'Build giao diện': 'UI build',
  ': OWASP Dependency-Check cho backend, chặn lỗi từ CVSS 7.':
    ': OWASP Dependency-Check for the backend, fails on CVSS 7 and above.',
  '9. Tài liệu liên quan': '9. Related docs',
  'kiến trúc, sự kiện Kafka, luồng dữ liệu': 'architecture, Kafka events, data flow',
  'cài đặt môi trường Windows': 'Windows environment setup',
  'sổ tay vận hành (topic *.dlt, tái lập chỉ mục, sao lưu)':
    'operations runbook (topic *.dlt, index rebuild, backup)',
  'hạ tầng và triển khai': 'infrastructure and deployment',
  'đặc tả, kế hoạch, hợp đồng, nhiệm vụ': 'specs, plans, contracts, tasks',
  'Nguồn: README.md và docs/ui-overview.html ở thư mục gốc repo.':
    'Source: README.md and docs/ui-overview.html at the repository root.',
  '1. Chuẩn bị một lần': '1. One-time setup',
  'Chạy các lệnh trong Command Prompt (cmd). Đổi đường dẫn repo cho khớp máy của bạn.':
    'Run the commands in Command Prompt (cmd). Change the repository path to match your machine.',
  '2. Khởi động hạ tầng Docker': '2. Start the Docker infrastructure',
  '3. Đồng bộ client Keycloak (một lần, khi Keycloak healthy)':
    '3. Sync the Keycloak client (once, when Keycloak is healthy)',
  '4. Chạy backend (mỗi service một cửa sổ cmd)': '4. Run the backend (one cmd window per service)',
  'master-service (cổng 8081)': 'master-service (port 8081)',
  'trade-service (cổng 8082)': 'trade-service (port 8082)',
  'logistics-service (cổng 8083)': 'logistics-service (port 8083)',
  'finance-service (cổng 8084)': 'finance-service (port 8084)',
  'platform-service (cổng 8085)': 'platform-service (port 8085)',
  'Dữ liệu mẫu:': 'Sample data:',
  'Kiểm tra:': 'Check:',
  'mỗi service trả về status UP tại /actuator/health, đổi cổng theo service.':
    'each service returns status UP at /actuator/health; change the port per service.',
  '5. Chạy giao diện': '5. Run the UI',
  '6. Dừng hệ thống': '6. Stop the system',
  'Dừng một service: nhấn Ctrl+C trong cửa sổ cmd của service đó.':
    'To stop one service: press Ctrl+C in that service cmd window.',
  'Dừng hạ tầng, giữ dữ liệu:': 'Stop the infrastructure, keep the data:',
  '. Thêm': '. Add',
  'sẽ xóa cả dữ liệu.': 'will also delete the data.',
  '7. Lỗi thường gặp': '7. Common errors',
  'Service không kết nối được Kafka: kiểm tra KAFKA_BOOTSTRAP_SERVERS là localhost:29092.':
    'Service cannot connect to Kafka: check that KAFKA_BOOTSTRAP_SERVERS is localhost:29092.',
  'Redis từ chối kết nối: thiếu REDIS_PASSWORD. Dòng for nạp biến đã đưa giá trị này vào.':
    'Redis refuses the connection: REDIS_PASSWORD is missing. The for line that loads variables has already put this value in.',
  'Màn hình báo lỗi tải, quyền không hiện: Keycloak chưa được bootstrap (mục 3).':
    'Screens show load errors and permissions do not appear: Keycloak has not been bootstrapped (section 3).',
};
