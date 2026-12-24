# cv-match: trợ lý ứng tuyển

Tải CV (PDF) và dán tin tuyển dụng để nhận điểm khớp, kỹ năng có hoặc thiếu kèm câu trích, và gợi ý sửa. Chạy độc lập, không dùng chung code hay hạ tầng với XNK.

## Chạy

Cần Java 21, Node 22 trở lên, Docker.

```bash
cd cv-match
cp .env.example .env                 # đổi mật khẩu trong .env
docker compose up -d                 # PostgreSQL + PGVector, cổng 5433
set -a && . ./.env && set +a
export ANTHROPIC_API_KEY=...
(cd backend && ./mvnw spring-boot:run)     # cổng 8095
(cd frontend && npm ci && npm start)       # http://localhost:4202
```

Trên Windows dùng `mvnw.cmd` và đặt biến môi trường theo cách của shell. Lần đầu chạy tải model embedding từ huggingface.co và thư viện PyTorch từ publish.djl.ai, cần mạng tới cả hai.

## Mô hình tự huấn luyện (tùy chọn)

```bash
cd cv-match/ml
python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
python train.py tfidf        # hoặc: e5
python evaluate.py tfidf val
python serve.py              # cổng 8096
# chạy backend với CVMATCH_EXTRACTOR=local
```

Kết quả và giới hạn: `docs/comparison.md`. Kịch bản demo: `docs/demo.md`.

## Cấu hình

| Biến | Mặc định | Ghi chú |
|---|---|---|
| `ANTHROPIC_API_KEY` | rỗng | Bí mật. Thiếu thì API trả 503 |
| `CVMATCH_MODEL` | `claude-sonnet-5-6` | |
| `CVMATCH_DB_PASSWORD` | rỗng | Bí mật, dùng cho cả docker compose và backend |
| `CVMATCH_EXTRACTOR` | `llm` | `local` để dùng mô hình tự huấn luyện |
| `CVMATCH_MODEL_PATH` | `artifacts/tfidf.joblib` | Cho `serve.py` |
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

Đo tìm kiếm theo nghĩa (recall@5, không gọi AI, cần Docker và huggingface.co): lệnh đánh giá ở trên chạy cả `RetrievalEvalTest`. Kết quả ngày 2026-12-24: 15/15 trên 20 tin giả (dễ, chưa phản ánh tin thật).
