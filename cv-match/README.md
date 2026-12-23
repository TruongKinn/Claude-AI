# cv-match: trợ lý ứng tuyển

Tải CV (PDF) và dán tin tuyển dụng để nhận điểm khớp, kỹ năng có hoặc thiếu kèm câu trích, và gợi ý sửa. Chạy độc lập, không dùng chung code hay hạ tầng với XNK.

## Chạy chặng 1

```bash
cd cv-match/backend && export ANTHROPIC_API_KEY=... && ../../backend/mvnw -f pom.xml spring-boot:run
cd cv-match/frontend && npm ci && npm start   # http://localhost:4201
```

Trên Windows dùng `mvnw.cmd`. `./mvnw` trong `cv-match/backend` cũng dùng được.

| Biến | Mặc định | Ghi chú |
|---|---|---|
| `ANTHROPIC_API_KEY` | rỗng | Bí mật. Thiếu thì API trả 503 |
| `CVMATCH_MODEL` | `claude-sonnet-5-6` | |
| `CVMATCH_PRICE_INPUTPERMTOK`, `CVMATCH_PRICE_OUTPUTPERMTOK` | không đặt | USD mỗi triệu token; thiếu thì không tính chi phí |

API chỉ lắng nghe ở `127.0.0.1:8095` và không có đăng nhập. Đừng đưa ra mạng khi chưa thêm xác thực.

## Đánh giá

Bộ dữ liệu trong `eval/cases` là **dữ liệu giả sinh theo mẫu, đáp án là bản nháp**: hãy rà, sửa và thêm ca khó trước khi trích số vào hồ sơ. Lệnh sau gọi AI thật (tốn tiền):

```bash
cd cv-match/backend && ./mvnw test -Dexcluded.groups= -Dgroups=eval
```

| Recall yêu cầu | Precision yêu cầu | Đúng có/thiếu | Token | Thời gian |
|---|---|---|---|---|
| chưa chạy | chưa chạy | chưa chạy | chưa chạy | chưa chạy |
