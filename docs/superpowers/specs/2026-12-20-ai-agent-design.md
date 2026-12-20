# Thiết kế: Trợ lý AI-AGENT cho nhân viên XNK

Ngày: 2026-12-20. Trạng thái: đã duyệt hướng tiếp cận trong hội thoại.

## Mục đích
Nhân viên nội bộ hỏi bằng ngôn ngữ tự nhiên về đơn hàng, hợp đồng, công nợ, lô hàng, tỷ giá và nhận câu trả lời dựa trên dữ liệu thật, thay vì phải mở nhiều màn hình.

## Mục tiêu
- Khung chat "Trợ lý XNK" trong `fe-noibo`.
- Agent chạy ở `platform-service`, gọi Claude API.
- Công cụ chỉ đọc, gọi lại API của các service bằng token của chính người dùng.
- Mọi câu hỏi và lần gọi công cụ được ghi vào `audit_log`.

## Không thuộc phạm vi (giai đoạn này)
- Hành động ghi: soạn nháp chứng từ, duyệt, sửa dữ liệu (giai đoạn sau, luôn cần người xác nhận).
- Cổng đối tác (`fe-doitac`) không có trợ lý.
- Đọc file đính kèm, cảnh báo rủi ro chủ động.

## Điều không được xảy ra
- Agent đọc được dữ liệu ngoài quyền hoặc ngoài chi nhánh của người dùng.
- Khóa API lộ trong code, yml, frontend hoặc log.
- Hành động của agent không có dấu vết kiểm toán.

## Ràng buộc
- Secret chỉ từ biến môi trường; thêm biến mới vào `.env.example`.
- Endpoint yêu cầu xác thực; kiểm tra quyền ở backend.
- Validate input; giới hạn tần suất (dùng cơ chế sẵn có của `xnk-common`).
- Đổi API thì cập nhật OpenAPI và sinh lại `projects/api-client`.
- Dependency mới (SDK Anthropic) phải nêu lý do.

## Các hướng đã cân nhắc
1. **Agent trong platform-service, công cụ gọi API service bằng token người dùng** (chọn): phân quyền và phạm vi chi nhánh vẫn do từng service quyết định; ít thay đổi kiến trúc.
2. Service AI riêng: tách biệt hơn nhưng thêm một service, schema, deploy cho phạm vi còn nhỏ.
3. Agent đọc thẳng DB/OpenSearch: nhanh nhưng bỏ qua phân quyền ở backend, bị loại.

## Thiết kế
- `POST /api/platform/v1/assistant/chat` nhận hội thoại, trả câu trả lời (stream nếu khả thi).
- Vòng lặp tool-use: model chọn công cụ → backend gọi API service tương ứng với token của người dùng → trả kết quả cho model.
- Bộ công cụ chỉ đọc ban đầu: tra đơn hàng, hợp đồng, công nợ, lô hàng, tỷ giá.
- Ghi `audit_log` cho mỗi câu hỏi và mỗi lần gọi công cụ (người dùng, công cụ, tham số, kết quả thành công hay lỗi).
- Giới hạn số vòng gọi công cụ và độ dài kết quả mỗi lần.
- Frontend: trang/panel chat trong `fe-noibo`, i18n đầy đủ, hiển thị lỗi 403/429 rõ ràng.

## Để người lập kế hoạch quyết
- Chọn mô hình (mặc định đề xuất `claude-sonnet-5-5`), cấu hình qua biến môi trường.
- Cách stream (SSE hay trả một lần); tên biến môi trường; danh sách endpoint cụ thể mà từng công cụ gọi, sau khi đọc OpenAPI trong `specs/`.
- Có lưu lịch sử hội thoại hay không: mặc định không lưu ngoài `audit_log`.
