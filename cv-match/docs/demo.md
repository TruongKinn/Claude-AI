# Kịch bản demo 5 phút

1. **Bài toán (30 giây):** chấm độ khớp CV mà không tin mù vào AI.
2. **Chấm CV (90 giây):** tải CV giả, dán tin, mở một kỹ năng "Có" để xem câu trích, chỉ một kỹ năng "Thiếu".
3. **Chống bịa (60 giây):** giải thích điểm do code tính; câu trích không có trong văn bản bị loại (`QuoteVerifier`, `Scorer`). Dùng ca `eval/cases/20` có chèn chỉ dẫn vào CV.
4. **Kho tin và hỏi đáp (60 giây):** lưu hai tin, hỏi "tin nào cần Kafka?", chỉ câu trích.
5. **Đo lường (60 giây):** bảng trong README và `comparison.md`, nói thẳng mô hình tự huấn luyện đang thua ở đâu và vì sao.

Trước buổi demo: chạy thử một lần với khóa thật, vì lần khởi động đầu phải tải model embedding.
