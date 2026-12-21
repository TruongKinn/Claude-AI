# Quickstart: kiểm chứng đầu cuối hệ thống XNK

**Feature**: `001-xnk-trade-management` | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

Tài liệu này là hướng dẫn **kiểm chứng**: sau khi xây xong từng cột mốc, chạy các kịch bản dưới đây để chứng minh tính năng hoạt động đầu cuối. Chi tiết cấu trúc dữ liệu và API nằm ở [data-model.md](./data-model.md) và [contracts/](./contracts/), không lặp lại ở đây.

> **Trạng thái hiện tại**: repo chưa có mã nguồn. Các lệnh, đường dẫn `backend/`, `frontend/`, `deploy/` và tài khoản mẫu bên dưới là **mục tiêu** sẽ tồn tại sau cột mốc M0 và M1 của plan. Chưa chạy được ngay bây giờ.

## 1. Điều kiện tiên quyết

| Công cụ | Yêu cầu | Máy hiện tại | Hành động |
|---------|---------|--------------|-----------|
| JDK | 21 LTS (tối thiểu 17) | 17.0.8 | Cài JDK 21 khi bắt đầu M0 |
| Node.js | ≥ 22.22.3 (Angular 22 và ng-zorro-antd 22) | **22.18.0** | **Phải nâng** trước khi tạo workspace Angular |
| npm | đi kèm Node | 10.9.3 | |
| Docker | Docker Desktop hoặc Engine, Compose v2 | 29.5.2 | Đủ |
| Maven | 3.9+ (hoặc dùng Maven Wrapper trong repo) | chưa kiểm tra | Wrapper được commit vào repo |
| RAM cho Docker | ≥ 8 GB cấp cho Docker Desktop | chưa kiểm tra | Kafka, OpenSearch, Keycloak, PostgreSQL chạy cùng lúc rất tốn bộ nhớ |

Kiểm tra nhanh:

```powershell
java -version
node -v
docker compose version
```

## 2. Dựng môi trường phát triển

Các lệnh dưới đây chạy được sau M0.

Khởi động hạ tầng:

```powershell
docker compose -f deploy/docker-compose.yml up -d
```

Đợi tất cả container báo `healthy`:

```powershell
docker compose -f deploy/docker-compose.yml ps
```

Build và chạy backend (mỗi service một cửa sổ terminal, hoặc dùng cấu hình chạy của IDE):

```powershell
./backend/mvnw -f backend/pom.xml -q -DskipTests install
./backend/mvnw -f backend/master-service/pom.xml spring-boot:run
```

Lặp lại cho `trade-service`, `logistics-service`, `finance-service`, `platform-service`.

Chạy frontend:

```powershell
npm --prefix frontend ci
npm --prefix frontend run start:noibo
npm --prefix frontend run start:doitac
```

Địa chỉ cục bộ (qua Nginx trong Compose): nội bộ `https://noibo.localhost`, đối tác `https://doitac.localhost`, Keycloak `https://auth.localhost`, Grafana `https://grafana.localhost`.

## 3. Dữ liệu mẫu

Seed chạy một lần sau khi các service lên (Flyway tạo schema, script seed nạp dữ liệu mẫu):

```powershell
./backend/mvnw -f backend/pom.xml -pl xnk-common -Pseed exec:java
```

Dữ liệu mẫu cần có để các kịch bản chạy được:

| Loại | Nội dung |
|------|----------|
| Chi nhánh | `HN` (Hà Nội), `HCM` (TP.HCM) |
| Đối tác | `PARTNER-A`, `PARTNER-B` (nước ngoài, mỗi bên một tài khoản cổng) |
| Đồng tiền | `VND` (gốc), `USD`, `EUR`, `JPY` |
| Người dùng nội bộ | một người cho mỗi role; `kd.hn` (`NV_KINH_DOANH`, chi nhánh HN, đối tác A, USD và EUR), `ct.hn`, `ct2.hn` (`NV_CHUNG_TU`), `gd` (`GIAM_DOC_XNK`), `tk.hn`, `tk.hcm` (`THU_KHO`), `kt` (`KE_TOAN`); HCM: `kd.hcm` (`NV_KINH_DOANH`, chi nhánh HCM, đối tác B, JPY), `ct.hcm` (`NV_CHUNG_TU`), `tk.hcm` (`THU_KHO`) |
| Người dùng đối tác | `a.partner` (`DOI_TAC`, đối tác A), `b.partner` (đối tác B) |
| Biểu thuế | mã HS mẫu có thuế nhập khẩu và VAT, trong đó một mã có **hai** biểu với ngày hiệu lực khác nhau |
| Ngưỡng duyệt | hợp đồng USD từ 100.000 trở lên cần Giám đốc XNK |
| Dữ liệu hai chi nhánh | chạy `deploy/seed/two-branch-demo.sql` (sau SeedRunner): HCM có hợp đồng `HD-DEMO-HCM-*`, đơn `DH-DEMO-HCM-*`, lô hàng `LH-DEMO-HCM-*`, chứng từ `CT-DEMO-HCM-*`, kho `HCM-KHO-01`; HN có kho `HN-KHO-01`. Dọn dẹp: `deploy/seed/two-branch-demo-clean.sql` |
| Dữ liệu hộp duyệt (xem biểu đồ) | chạy `deploy/seed/approval-inbox-demo.sql` (sau SeedRunner): 100 hợp đồng `HD-DEMO-AP-*` chờ duyệt (HCM, một nửa cần Giám đốc XNK) và 100 đơn `DH-DEMO-AP-*` chờ duyệt (HN). Dọn dẹp: `deploy/seed/approval-inbox-demo-clean.sql` |

Mật khẩu của tài khoản mẫu sinh ngẫu nhiên khi seed và ghi vào `deploy/.env.local` (không commit). Không có mật khẩu mặc định trong mã.

## 4. Kịch bản kiểm chứng theo user story

Mỗi kịch bản ghi kết quả mong đợi và FR/SC được chứng minh. Chạy bằng giao diện hoặc bằng bộ test Playwright tương ứng ở `frontend/e2e/`.

### US1 – Phạm vi và quyền (sau M1)

1. Đăng nhập `kd.hn`, mở danh sách đơn. **Mong đợi**: chỉ thấy đơn của đối tác A, chi nhánh HN, đồng tiền USD hoặc EUR.
2. Thử tạo đơn bằng JPY hoặc cho đối tác B. **Mong đợi**: bị từ chối, mã lỗi `SCOPE_CURRENCY_DENIED` hoặc `SCOPE_PARTNER_DENIED`.
3. Dùng token của `kd.hn` gọi trực tiếp API duyệt đơn (không qua giao diện). **Mong đợi**: `403`.
4. Chạy ma trận test phân quyền:

```powershell
./backend/mvnw -f backend/pom.xml -Dtest='AuthorizationMatrix*' test
```

**Chứng minh**: FR-001 đến FR-005, SC-001.

### US2 – Hợp đồng và đơn hàng (sau M2)

1. `kd.hn` tạo hợp đồng USD giá trị 150.000 và nộp. **Mong đợi**: trạng thái `PENDING_APPROVAL`, `requiresDirectorApproval = true`.
2. Một người dùng không phải Giám đốc cố duyệt. **Mong đợi**: `403 APPROVAL_ROLE_REQUIRED`. `gd` duyệt thành công.
3. Tạo đơn nhập gắn hợp đồng, nộp, duyệt. **Mong đợi**: đơn kế thừa đối tác, đồng tiền, Incoterms; sự kiện `order.approved` có trong `outbox_event` và trên Kafka.
4. Gửi lại đúng yêu cầu tạo đơn với cùng `Idempotency-Key`. **Mong đợi**: không có đơn thứ hai, phản hồi có `Idempotency-Replayed: true`.

**Chứng minh**: FR-006 đến FR-008, FR-010, SC-003.

### US3 – Chứng từ và tách biệt người lập, người duyệt (sau M3)

1. `ct.hn` tạo chứng từ, tải tệp PDF, đợi `scanStatus = CLEAN`, nộp.
2. `ct.hn` thử duyệt chứng từ của chính mình. **Mong đợi**: `403 SELF_APPROVAL_FORBIDDEN`.
3. Người có quyền duyệt khác từ chối kèm lý do. **Mong đợi**: chứng từ về `REJECTED`, dòng thời gian có đủ các bước và lý do.
4. Tải tệp giả nhiễm mã độc mẫu (tệp thử EICAR). **Mong đợi**: `scanStatus = INFECTED`, không nộp được.
5. Tải tệp `.exe` đổi đuôi thành `.pdf`. **Mong đợi**: `415`.
6. Xem và tải một chứng từ, rồi mở nhật ký kiểm toán. **Mong đợi**: có bản ghi `ACCESS` cho từng lượt.

**Chứng minh**: FR-011 đến FR-015, FR-031, SC-002, SC-007.

### US4 – Lô hàng và kho (sau M4)

1. `logistics` tạo lô hàng từ đơn đã duyệt, thêm container, chuyển trạng thái lần lượt đến `ARRIVED`. **Mong đợi**: nhảy cóc trạng thái bị từ chối `409`.
2. `tk.hn` nhập kho tại kho Hà Nội. **Mong đợi**: tồn Hà Nội tăng, tồn HCM không đổi.
3. `tk.hn` mở kho HCM theo id. **Mong đợi**: `404`.

**Chứng minh**: FR-016, FR-017.

### US7 – Nhập hàng loạt, tìm kiếm, thông báo (sau M5)

1. Tạo tệp XLSX 5.000 dòng, trong đó khoảng 50 dòng lỗi, rồi nhập. **Mong đợi**: hoàn tất dưới 5 phút; các dòng hợp lệ được nhập; danh sách lỗi nêu số dòng và lý do.
2. Dừng service giữa lúc nhập rồi khởi động lại. **Mong đợi**: job chạy tiếp từ điểm dừng, không tạo trùng.
3. Tìm một mã chứng từ bằng ô tìm kiếm. **Mong đợi**: kết quả chỉ gồm dữ liệu trong phạm vi.
4. Từ chối một chứng từ. **Mong đợi**: người lập nhận thông báo trên giao diện và email (MailHog) trong vòng 1 phút.
5. Yêu cầu xuất báo cáo lớn. **Mong đợi**: giao diện không bị chặn; có thông báo khi sẵn sàng tải.

**Chứng minh**: FR-009, FR-026 đến FR-028, SC-004, SC-005, SC-010.

### US5 – Tài chính (sau M6)

1. Nhập tỷ giá USD cho hôm qua và hôm nay khác nhau (tay hoặc CSV).
2. Ghi nhận hai giao dịch USD ở hai ngày đó. **Mong đợi**: mỗi giao dịch quy đổi theo tỷ giá đúng ngày; `rateId` được lưu.
3. Duyệt hai đơn có ngày nằm hai phía ngày hiệu lực của biểu thuế mẫu. **Mong đợi**: mỗi đơn dùng đúng biểu; thuế ước tính ghi `ESTIMATE`.
4. Chuyển lô hàng sang `CUSTOMS_CLEARANCE`. **Mong đợi**: thuế chuyển sang `FINAL`, biểu thuế dùng được lưu.
5. `kt` ghi nhận thanh toán một phần, rồi đủ. **Mong đợi**: công nợ qua `PARTIAL` rồi `SETTLED`.
6. Đổi tỷ giá cuối ngày và chạy tính lại. **Mong đợi**: có `revaluation_entry` ghi chênh lệch; chạy lần hai đồng thời bị từ chối `409`.

**Chứng minh**: FR-018 đến FR-023, FR-037, SC-006.

### US6 – Cổng đối tác (sau M7)

1. Đăng nhập cổng đối tác bằng `a.partner`. **Mong đợi**: giao diện tiếng Anh, chỉ thấy đơn và chứng từ của đối tác A.
2. Mở trực tiếp URL một đơn của đối tác B. **Mong đợi**: `404`.
3. Dùng token đối tác gọi một API nội bộ (ví dụ tạo hợp đồng). **Mong đợi**: `403`.
4. Dùng token realm đối tác để gọi `/api/finance/v1/payments`. **Mong đợi**: không có dữ liệu ngoài phạm vi đối tác A.
5. Tải một chứng từ. **Mong đợi**: có bản ghi `ACCESS` trong nhật ký.

**Chứng minh**: FR-024, FR-025, SC-008.

## 5. Kiểm tra chất lượng xuyên suốt

| Kiểm tra | Lệnh hoặc cách làm | Chứng minh |
|----------|--------------------|------------|
| Test đơn vị và tích hợp backend | `./backend/mvnw -f backend/pom.xml verify` (Testcontainers cần Docker) | Logic nghiệp vụ, ranh giới |
| Test hợp đồng sự kiện | Chạy cùng `verify`, nhóm `EventContract*` | Phong bì và payload khớp schema |
| Test frontend | `npm --prefix frontend test` | Component và service |
| Test E2E | `npm --prefix frontend run e2e` | Các luồng chính |
| Quét phụ thuộc | `./backend/mvnw -f backend/pom.xml org.owasp:dependency-check-maven:aggregate` và `npm --prefix frontend audit` | Không có lỗ hổng mức cao |
| Rate limit | Gửi liên tiếp 6 lần đăng nhập sai | `429` hoặc khóa tạm kèm `Retry-After` (FR-034) |
| Sao lưu và khôi phục | Chạy kịch bản trong `deploy/backup/` rồi khôi phục vào cơ sở dữ liệu trống | FR-038, RPO và RTO |
| Quan sát | Mở Grafana, xem dashboard sức khỏe dịch vụ, lag Kafka, lỗi batch | Thiết kế mục 11 |

## 6. Xử lý sự cố thường gặp

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|-------------|------------------------|------------|
| `ng` báo phiên bản Node không được hỗ trợ | Node thấp hơn 22.22.3 | Nâng Node (xem mục 1) |
| OpenSearch hoặc Kafka tự thoát | Thiếu RAM cho Docker | Tăng bộ nhớ Docker Desktop lên ít nhất 8 GB |
| Keycloak trả `invalid_issuer` | Token từ realm khác với realm service chấp nhận | Kiểm tra cấu hình hai issuer ở [research.md](./research.md) R6 |
| Thông báo không tới | Consumer lag hoặc sự kiện nằm ở `.dlt` | Xem dashboard lag Kafka và topic `*.dlt` |
| Tìm kiếm thiếu dữ liệu | Chỉ mục lệch | Chạy job `reindex-opensearch` (`POST /api/platform/v1/reindex`) |
