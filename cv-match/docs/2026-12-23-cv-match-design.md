# Trợ lý ứng tuyển (cv-match): thiết kế chặng 1

Ngày: 2026-12-23. Trạng thái: **chờ duyệt**.

## Mục đích

Dự án minh họa việc đưa AI vào sản phẩm bằng Java và Angular. Cần cho thấy cách thiết kế hệ thống có AI: xử lý khi AI trả sai, đo chất lượng, đo chi phí.

## Mục tiêu, ngoài phạm vi, điều cần tránh

- **Mục tiêu:** tải CV (PDF), dán tin tuyển dụng, nhận điểm khớp, kỹ năng có và thiếu kèm câu trích, gợi ý sửa CV.
- **Ngoài phạm vi chặng 1:** đăng nhập, lưu lịch sử, hỏi đáp (chặng 2), mô hình tự huấn luyện (chặng 3), triển khai công khai.
- **Cần tránh:** AI tự cho điểm; hiện câu trích không có trong văn bản gốc; đưa CV thật vào repo (repo công khai); sửa bất kỳ file nào đang có của XNK.

## Vị trí trong repo

Mọi thứ nằm trong `cv-match/`:

```
cv-match/
  backend/    Maven riêng, không khai báo module trong backend/pom.xml
  frontend/   ứng dụng Angular riêng, package.json riêng
  eval/       bộ CV và tin giả kèm đáp án
  docs/
```

Không dùng chung code, cơ sở dữ liệu hay Keycloak với XNK. CI của XNK chưa build thư mục này; thêm CI sẽ phải thêm file workflow mới, để sau.

## Các cách đã cân nhắc

| Cách | Được và mất |
|---|---|
| AI đối soát chứng từ trong XNK | Đúng nghiệp vụ XNK, nhưng phải đụng code đang có |
| Hỏi đáp trên chứng từ, hợp đồng | Tận dụng trợ lý hiện có, nhưng phải sửa và kiểm soát quyền |
| **Chấm CV thành thành phần riêng (đã chọn)** | Không đụng code cũ; đổi lại hai sản phẩm không liên quan nằm chung repo |

## Công nghệ

Java 21, Spring Boot 4.1.x, Spring AI 2.0.x (dòng tương thích với Boot 4.1), Angular 22, ng-zorro-antd 22. Thư viện đọc PDF chọn khi lập kế hoạch.

Model mặc định là Claude, tên model cấu hình được. Khóa API lấy từ biến môi trường `ANTHROPIC_API_KEY`.

## Luồng xử lý

1. `POST /api/analyses` (multipart: file CV, nội dung tin).
2. Kiểm tra file là PDF theo nội dung, tối đa 5 MB; tin tối đa 20.000 ký tự. Trích văn bản. PDF không có chữ (ảnh quét) thì báo lỗi rõ.
3. AI tách từ **tin**: danh sách kỹ năng yêu cầu, mỗi mục có loại (bắt buộc hoặc ưu tiên) và câu trích.
4. AI đối chiếu với **CV**: mỗi kỹ năng có hoặc không, kèm câu trích nếu có.
5. Code kiểm câu trích (bỏ khác biệt khoảng trắng và hoa thường). Kỹ năng yêu cầu có câu trích không nằm trong tin thì bị loại. "Có" mà câu trích không nằm trong CV thì thành "chưa chứng minh được".
6. Code tính điểm: bắt buộc trọng số 2, ưu tiên trọng số 1; điểm = tổng trọng số đạt / tổng trọng số × 100, làm tròn.
7. AI viết gợi ý sửa CV cho phần thiếu; không được gợi ý khai kinh nghiệm không có.

Nội dung CV và tin được coi là dữ liệu, không phải chỉ dẫn cho model.

## Lỗi

- AI trả sai cấu trúc: thử lại một lần, rồi báo lỗi.
- Hết thời gian hoặc thiếu khóa API: báo lỗi rõ, không trả điểm giả.
- Không còn kỹ năng nào sau bước kiểm câu trích: không tính điểm, báo tin không đủ thông tin.

## Giao diện

Một màn hình: khung tải CV, ô dán tin, nút chấm; kết quả gồm vòng phần trăm, danh sách kỹ năng (bấm để xem câu trích), gợi ý.

## Riêng tư và bảo mật

Không lưu CV và tin; không ghi nội dung vào log. API không đăng nhập nên chỉ lắng nghe ở `127.0.0.1`, CORS chỉ cho origin của frontend. Nội dung CV được gửi tới nhà cung cấp AI; màn hình phải nói rõ điều này.

## Đo lường và kiểm thử

- Mỗi lần chấm ghi thời gian, số token, chi phí ước tính (không ghi nội dung).
- `eval/`: 20 cặp CV và tin giả, người dùng tự chấm đáp án. Đo tỷ lệ tìm đúng kỹ năng yêu cầu và tỷ lệ kết luận có/thiếu đúng. Chạy tay, vì tốn tiền gọi AI.
- Test viết trước cho tính điểm và kiểm câu trích. Test API dùng model giả.

## Hoàn thành khi

Chạy được trên máy theo README, test qua, chạy bộ đánh giá ra con số ghi vào README.

## Để người làm quyết

Cấu trúc package, tên lớp, nội dung prompt, cách bố trí chi tiết màn hình.
