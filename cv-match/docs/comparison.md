# Phân loại câu trong tin: AI so với mô hình tự huấn luyện

Dữ liệu huấn luyện và kiểm tra hiện là **dữ liệu giả sinh theo khuôn câu**, chưa được người rà. Số dưới đây chỉ cho thấy đường ống chạy được, chưa dùng để kết luận chất lượng.

| Cách | Macro F1 (val) | Macro F1 (test, khuôn câu mới) | Thời gian mỗi câu | Chi phí |
|---|---|---|---|---|
| TF-IDF + hồi quy logistic | 0,83 | 0,50 | dưới 0,1 ms | không |
| e5 + hồi quy logistic | 0,90 | 0,86 | khoảng 2,5 ms (CPU) | không |
| AI (chặng 1) | chưa chạy | chưa chạy | chưa chạy | chưa chạy |

## Nhận xét hiện tại

TF-IDF tụt mạnh khi gặp cách viết mới (0,83 xuống 0,50) vì học thuộc khuôn câu; e5 giữ được 0,86. Cả hai mới đo trên dữ liệu giả, và cột AI chưa chạy, nên mặc định vẫn là AI (`CVMATCH_EXTRACTOR=llm`).

## Việc cần làm để có kết luận

1. Thay `ml/data/test.jsonl` bằng câu bạn tự viết hoặc lấy từ tin thật đã bỏ thông tin định danh.
2. Sau đó huấn luyện lại và đo: `python train.py e5 && python evaluate.py e5 test`.
3. So cả ba cách trên cùng bộ `eval/cases` bằng `AiEvalTest` với `CVMATCH_EXTRACTOR=llm` rồi `local` (bước đối chiếu CV vẫn gọi AI).
