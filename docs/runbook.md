# Sổ tay vận hành XNK

Tài liệu này hướng dẫn các thao tác vận hành thường gặp: xử lý sự kiện lỗi (topic `*.dlt`), dựng lại chỉ mục tìm kiếm, chạy lại job nền và khôi phục từ sao lưu. Kiến trúc và tên topic xem [architecture.md](architecture.md). Hợp đồng sự kiện xem [contracts/events.md](../specs/001-xnk-trade-management/contracts/events.md).

Các lệnh dưới đây chạy từ thư mục gốc repo, với Docker Compose phát triển (`deploy/docker-compose.yml`). Môi trường khác thay bằng công cụ tương ứng.

> **Lưu ý:** mã hiện tại chưa có bước tự tạo topic Kafka (không có bean `NewTopic`), và broker dựng trong compose tắt `KAFKA_AUTO_CREATE_TOPICS_ENABLE`. Topic phải được tạo trước khi chạy (xem mục 1.1). Lỗi này cũng làm việc đưa sự kiện vào `*.dlt` thất bại nếu topic DLT chưa có.

## 1. Xử lý topic `*.dlt`

### 1.1 Tạo topic và kiểm tra

Consumer chuyển sự kiện sang `<topic>.<group>.dlt` sau 4 lần thử lại (1 giây, 5 giây, 30 giây, 2 phút). Ví dụ: `xnk.trade.v1.platform.search.dlt`.

Liệt kê topic:

```powershell
docker compose -f deploy/docker-compose.yml exec kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server kafka:9092 --list
```

Tạo topic nghiệp vụ còn thiếu (6 phân vùng) và topic audit (12 phân vùng), theo [events.md](../specs/001-xnk-trade-management/contracts/events.md) mục 2:

```powershell
docker compose -f deploy/docker-compose.yml exec kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server kafka:9092 --create --if-not-exists --topic xnk.trade.v1 --partitions 6 --replication-factor 1
```

Thay `xnk.trade.v1` bằng từng topic cần tạo. Topic DLT tạo cùng số phân vùng với topic gốc.

### 1.2 Xem sự kiện lỗi

```powershell
docker compose -f deploy/docker-compose.yml exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server kafka:9092 --topic xnk.trade.v1.platform.search.dlt --from-beginning --property print.headers=true --property print.key=true --max-messages 20
```

Các header `kafka_dlt-exception-message` và `kafka_dlt-original-topic` (do Spring Kafka thêm) cho biết nguyên nhân và topic gốc. Giữ nguyên `eventId` để đối chiếu với `processed_event`.

### 1.3 Phân loại

| Nguyên nhân thường gặp | Cách xử lý |
|------------------------|-----------|
| Thiếu bản sao tham chiếu (đối tác, sản phẩm chưa có khi `order.approved` đến trước) | Sửa dữ liệu tham chiếu, rồi phát lại (mục 1.4). Không bỏ qua sự kiện. |
| Lỗi tạm thời (DB hoặc Redis không sẵn sàng, timeout) | Khắc phục hạ tầng, rồi phát lại. |
| Lỗi schema (payload không đúng `schemaVersion`) | Sửa consumer hoặc producer theo hợp đồng, không sửa tay payload. |
| Lỗi nghiệp vụ không thể phục hồi | Ghi lại `eventId` và lý do vào sổ sự cố, báo người phụ trách nghiệp vụ. Không phát lại. |

### 1.4 Phát lại sự kiện

Consumer là idempotent (ghi `processed_event` cùng transaction), nên phát lại không gây xử lý kép. Sau khi sửa nguyên nhân:

1. Đọc các bản ghi cần phát lại từ topic DLT, lưu ra tệp (không xóa topic DLT).
2. Phát từng bản ghi về topic gốc, giữ nguyên khóa (`aggregateId`) và giá trị.
3. Theo dõi consumer group tương ứng cho đến khi lag về 0 (`kafka-consumer-groups.sh --describe --group <group>`).

Không xóa topic DLT cho đến khi đã kiểm tra sự kiện đã được xử lý (có dòng trong `processed_event`).

## 2. Dựng lại chỉ mục OpenSearch

Dùng khi chỉ mục lệch, bị mất, hoặc sau khi đổi mapping (`IndexMappings`).

1. Kiểm tra OpenSearch đang chạy: `curl http://localhost:9200/_cluster/health` (cổng mặc định, chỉ bind 127.0.0.1).
2. Kích hoạt job bằng tài khoản có quyền `user:manage`:

   ```powershell
   curl -X POST http://localhost:8085/api/platform/v1/reindex -H "Authorization: Bearer <access token>"
   ```

   Thành công trả HTTP 202 với `status = QUEUED`. Nếu job đang chạy, API báo lỗi trạng thái không hợp lệ.
3. Theo dõi log `platform-service`. Lỗi được ghi với thông điệp `Dựng lại OpenSearch thất bại`.
4. Sau khi xong, kiểm tra số tài liệu và tìm thử một từ khóa.

**Lưu ý:** job `reindex-opensearch` dựng lại từ bảng `platform.search_document`, không đọc trực tiếp các bảng nghiệp vụ. Nếu bảng này thiếu dữ liệu, job không khôi phục được phần thiếu. Khi đó cần đưa lại các sự kiện `order.*`, `document.*`, `partner.changed` (consumer `platform.search`) hoặc nạp lại từ nguồn. Kịch bản nạp lại từ nguồn chưa có trong repo.

## 3. Chạy lại job nền

Job theo lịch dùng ShedLock, nên chỉ một instance chạy tại một thời điểm. Job nhập đơn và đánh giá lại có điểm dừng (`batch_checkpoint`).

| Job | Lịch tự động | Chạy thủ công | Ghi chú |
|-----|--------------|---------------|---------|
| Đồng bộ tỷ giá (finance) | 09:00 hằng ngày, `Asia/Ho_Chi_Minh` | Nhập CSV: `POST /api/finance/v1/exchange-rates/imports` (quyền `rate:manage`) | Không có endpoint kích hoạt lại job đồng bộ theo nguồn. Nếu nguồn lỗi, nhập tay từ CSV. |
| Đánh giá lại công nợ ngoại tệ (finance) | 01:00 hằng ngày | `POST /api/finance/v1/revaluations` (quyền `finance:revalue`), trả HTTP 202 | Chạy lại trong cùng ngày không ghi trùng (khóa duy nhất trên `revaluation_entry`). Nếu đang chạy, API báo lỗi. |
| Nhập đơn hàng (trade) | Theo yêu cầu | `POST /api/trade/v1/order-imports` (tệp XLSX tối đa 20 MB) | Cùng nội dung tệp (sha256) trả về job cũ, không tạo job mới. Job `QUEUED` hoặc `RUNNING` được chạy tiếp tự động khi service khởi động lại. Dòng lỗi xem tại `GET /api/trade/v1/order-imports/{id}/errors`. |
| Quét tệp chờ (logistics) | Mỗi 5 giây | Không cần | Tắt bằng `xnk.malware-scan.scheduler-enabled=false` khi bảo trì ClamAV. |
| Dựng lại OpenSearch (platform) | Theo yêu cầu | Mục 2 | |

Quy trình chạy lại an toàn:

1. Xác nhận job trước đó không còn ở trạng thái `RUNNING` (xem log hoặc bảng `batch_checkpoint`). Nếu service đã dừng giữa chừng, ShedLock tự hết hạn sau `lockAtMostFor`.
2. Chạy lại theo bảng trên. Với nhập đơn, nộp đúng tệp gốc để trùng sha256.
3. Kiểm tra số dòng đúng, không có đơn trùng.

## 4. Khôi phục từ sao lưu

Mục tiêu đề xuất (chờ xác nhận, R31): RPO 24 giờ, RTO 4 giờ. Kịch bản khôi phục cần được chạy thử hằng tháng.

**Trạng thái hiện tại:** script có trong `deploy/backup/` (`pg-backup.sh`, `minio-mirror.sh`, `restore-drill.sh`), nhưng chưa gắn lịch và chưa chạy thử trên dữ liệu thật. Các lệnh thủ công ở mục 4.1 và 4.3 là phương án dự phòng.

### 4.0 Lịch sao lưu tự động

Sao lưu chạy ngoài JVM nên không nằm trong màn hình job. Đặt lịch bằng Task Scheduler trên máy deploy.

| Việc | Script | Lịch đề xuất | Ghi chú |
|------|--------|--------------|---------|
| Sao lưu PostgreSQL | `deploy/backup/pg-backup.sh` | 02:00 hằng ngày | Giữ 14 ngày (`BACKUP_RETENTION_DAYS`) |
| Sao lưu MinIO | `deploy/backup/minio-mirror.sh` | 02:30 hằng ngày | Chỉ ghi thêm, không xóa ở đích |
| Chạy thử khôi phục | `deploy/backup/restore-drill.sh` | 03:00 ngày 1 hằng tháng | Ghi vào DB riêng, từ chối nếu DB đích đã có dữ liệu |

Biến môi trường (`PGHOST`, `PGPASSWORD`, `MINIO_*_SECRET_KEY`...) đặt ở cấp người dùng hoặc máy, không ghi vào lệnh của tác vụ. Ví dụ tạo tác vụ sao lưu PostgreSQL (chạy dưới Git Bash, cần `pg_dump` trong PATH của Git Bash):

```powershell
schtasks /Create /TN "XNK-PgBackup" /SC DAILY /ST 02:00 /TR "\"C:\Program Files\Git\bin\bash.exe\" -lc \"cd /d/AI-AGENT/Claude-AI/Claude-AI && bash deploy/backup/pg-backup.sh\""
```

Lệnh trên chưa được kiểm chứng trên máy này. Chạy thử `bash deploy/backup/pg-backup.sh` bằng tay trước khi đặt lịch, và kiểm tra tệp `.dump` mới xuất hiện trong `deploy/backup/out`.

### 4.1 Sao lưu PostgreSQL thủ công

Dump định dạng nhị phân, lưu trong container rồi sao chép ra máy:

```powershell
docker compose -f deploy/docker-compose.yml exec postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/xnk.dump'
docker compose -f deploy/docker-compose.yml cp postgres:/tmp/xnk.dump D:\backup\xnk-YYYYMMDD.dump
```

Lưu bản sao ra nơi khác máy chủ. Không lưu file `.env` cùng nơi với bản dump.

### 4.2 Sao lưu tệp MinIO

Đồng bộ bucket chứng từ và báo cáo sang MinIO thứ hai bằng `deploy/backup/minio-mirror.sh`, chạy hằng ngày theo mục 4.0. Script cần MinIO Client (`mc`) trong PATH và các biến `MINIO_SRC_*`, `MINIO_DST_*`. Mặc định sao chép `xnk-documents` và `xnk-reports` (đổi bằng `MINIO_BUCKETS`). Script không xóa gì ở đích.

### 4.3 Khôi phục PostgreSQL

1. Dừng các service Spring (master, trade, logistics, finance, platform) để không ghi thêm dữ liệu.
2. Chép dump vào container và khôi phục:

   ```powershell
   docker compose -f deploy/docker-compose.yml cp D:\backup\xnk-YYYYMMDD.dump postgres:/tmp/xnk.dump
   docker compose -f deploy/docker-compose.yml exec postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists /tmp/xnk.dump'
   ```

   Role `xnk_*` và schema được tạo bởi `deploy/postgres/init/01-schemas.sql`, chỉ chạy khi volume trống. Nếu khôi phục vào máy mới, tạo volume mới để script init chạy trước, rồi mới `pg_restore`.
3. Kiểm tra số dòng của vài bảng chính (`trade.trade_order`, `finance.account_item`, `platform.audit_log`).

### 4.4 Sau khi khôi phục

- **Chỉ mục tìm kiếm:** chạy lại job dựng lại OpenSearch (mục 2).
- **Phân quyền đệm:** `AccessContext` trong Redis có TTL 3 phút, tự hết hạn. Chờ tối đa 3 phút trước khi kiểm tra quyền.
- **Sự kiện chưa gửi:** bản ghi `outbox_event` chưa đánh dấu đã gửi sẽ được gửi lại. Consumer idempotent nên không xử lý kép. Kiểm tra lag consumer group.
- **Tệp:** đối chiếu `sha256` trong bảng tệp với object trong MinIO. Tệp thiếu cần nạp lại từ bản sao MinIO.

### 4.5 Kiểm thử khôi phục hằng tháng

Chạy `deploy/backup/restore-drill.sh` với `DRILL_DB` là một cơ sở dữ liệu trống (mặc định `xnk_restore_drill`). Script từ chối chạy nếu `DRILL_DB` trùng `PGDATABASE` hoặc đã có bảng nghiệp vụ, và tự xóa DB sau khi xong trừ khi đặt `KEEP_DRILL_DB=1`. `RTO_BUDGET_SECONDS` mặc định 14400 (4 giờ) để so sánh.

Ghi lại thời gian từng bước, số dòng đối chiếu và thời gian đạt trạng thái sẵn sàng. So sánh với RTO 4 giờ và cập nhật kết quả vào sổ vận hành.

## 5. Trợ lý AI (platform-service)

API `POST /api/platform/v1/assistant/chat`, gọi Claude Messages API (`anthropic-version: 2026-10-21`) hoặc Gemini `generateContent`; `GET /api/platform/v1/assistant/providers` liệt kê nhà cung cấp cho màn hình. Cấu hình ở khối `xnk.assistant` trong `application.yml`.

**Đặt khóa.** Lấy `ANTHROPIC_API_KEY` từ kho secret và truyền cho platform-service qua biến môi trường. Không ghi khóa vào `application*.yml`, mã nguồn, log hay tệp `.env` được commit. Để dùng Gemini, đặt thêm `GEMINI_API_KEY` (lấy trong Google AI Studio, cũng từ kho secret). Nhà cung cấp nào có khóa khác rỗng thì khả dụng; `ASSISTANT_DEFAULT_PROVIDER` (`claude`/`gemini`, mặc định rỗng = tự chọn) chỉ có tác dụng khi nhà cung cấp đó có khóa. Tùy chọn: `GEMINI_MODEL` (mặc định `gemini-3.6-flash`; kiểm tra model còn dùng được và có gói miễn phí trong AI Studio), `ANTHROPIC_MODEL` (mặc định `claude-sonnet-5-5`), `TRADE_SERVICE_URL`, `FINANCE_SERVICE_URL`, `LOGISTICS_SERVICE_URL`, `MASTER_SERVICE_URL` (mặc định `http://localhost:8081`; công cụ `search_products` tra sản phẩm ở master-service, chỉ đọc bằng token người dùng).

**Xoay khóa.** Tạo khóa mới trên Claude Console, cập nhật trong kho secret, khởi động lại platform-service (khóa chỉ đọc lúc khởi động), kiểm tra bằng một câu hỏi thử, rồi thu hồi khóa cũ.

**Mã lỗi.**

| Mã | Ý nghĩa | Xử lý |
|----|---------|-------|
| 503 | Không nhà cung cấp nào có khóa, hoặc nhà cung cấp được chọn không truy cập được (kể cả Gemini gói miễn phí hết hạn mức 429: lỗi nhà cung cấp được che nên người dùng chỉ thấy 503). Service dữ liệu (trade/finance/logistics) lỗi hay quá hạn không gây 503: công cụ trả kết quả lỗi "Dịch vụ dữ liệu tạm thời không khả dụng" trong phản hồi 200 và trợ lý trả lời theo đó | Kiểm tra `ANTHROPIC_API_KEY`/`GEMINI_API_KEY` đã nạp vào tiến trình, kết nối ra `https://api.anthropic.com` và các `*_SERVICE_URL`; xem log platform-service |
| 400 | Chọn nhà cung cấp không tồn tại hoặc chưa có khóa (`provider` trong yêu cầu), hoặc yêu cầu không hợp lệ | Đặt khóa tương ứng và khởi động lại, hoặc chọn nhà cung cấp khác trên màn hình; không gọi mạng ra ngoài |
| 429 | Vượt 20 yêu cầu mỗi phút cho mỗi người dùng | Chờ hết cửa sổ 1 phút; chỉnh luật `assistant` trong `application.yml` nếu cần |
| 403 | Tài khoản đối tác hoặc thiếu quyền `report:view` | Đúng thiết kế, không phải sự cố |

**Kiểm toán.** Mỗi lần hỏi có một bản ghi `audit_log` với hành động `assistant.chat`, loại ACCESS, lưu câu hỏi (tối đa 500 ký tự), nhà cung cấp (`provider`), model (`model`) và từng lần gọi công cụ: tên công cụ, tham số (cắt 500 ký tự) và kết quả thành công/lỗi. Bản ghi vẫn được ghi khi lượt hỏi lỗi giữa chừng. Không lưu token, khóa API hay nội dung kết quả công cụ.

**Dữ liệu hội thoại.** Hệ thống không lưu lịch sử hội thoại; trình duyệt gửi lại các tin trước đó trong mỗi yêu cầu.
