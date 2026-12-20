# Thiết kế: Trợ lý soạn nháp đơn hàng

Ngày: 2026-12-20
Trạng thái: Đã duyệt (phạm vi và cách làm). Bốn điểm ở mục 9 được ghi mặc định, chờ người dùng xác nhận lại
Liên quan: [2026-12-20-ai-agent-design.md](2026-12-20-ai-agent-design.md), `specs/001-xnk-trade-management/contracts/openapi/trade-service.yaml`

## 1. Mục tiêu

Nhân viên mô tả đơn hàng bằng tiếng Việt trong màn hình Trợ lý XNK. Trợ lý đọc hợp đồng và sản phẩm liên quan, soạn sẵn một bản nháp đơn hàng, hiển thị để người dùng xem và sửa. Người dùng bấm lưu thì đơn được tạo bằng đúng luồng hiện có, ở trạng thái `DRAFT`.

Trợ lý **không** tự tạo, sửa, gửi duyệt hay duyệt đơn. Mọi ghi dữ liệu do người dùng thực hiện trên form chuẩn.

## 2. Phi mục tiêu

- Không gửi duyệt (`submit`) và không duyệt (`approve`) đơn.
- Không tạo hợp đồng, không sửa đơn đã có.
- Không tự chọn giá cuối cùng khi người dùng không nêu. Thiếu giá thì để trống, không đoán.
- Không tạo đơn cho đối tác hoặc chi nhánh mà người dùng không có quyền.

## 3. Người dùng và quyền

- Người dùng nội bộ có quyền `order:create`. Đây là quyền ghi đã có sẵn, trợ lý **không** cần quyền mới.
- Việc lưu đơn thực hiện bằng token của chính người dùng, nên backend vẫn kiểm tra quyền và phạm vi chi nhánh, đối tác, đồng tiền như `createOrder` đang làm.
- Trợ lý soạn nháp chỉ cần quyền đọc: `contract:read`, `order:read`, và tra cứu sản phẩm. Quyền ghi không bao giờ được dùng trong bước soạn.

## 4. Luồng sử dụng

1. Người dùng nhập: "Tạo đơn 500 bao gạo cho khách ABC theo hợp đồng HD-2026-014, giá 12 USD mỗi bao".
2. Trợ lý gọi tool đọc để tìm hợp đồng và sản phẩm.
3. Nếu thiếu thông tin bắt buộc hoặc có nhiều kết quả trùng, trợ lý hỏi lại thay vì đoán.
4. Trợ lý trả về một **thẻ nháp đơn** trong khung chat: hợp đồng, đối tác, chi nhánh, đồng tiền, ngày đơn, danh sách dòng hàng (sản phẩm, số lượng, đơn giá, thành tiền), tổng tiền.
5. Người dùng bấm "Mở để chỉnh và lưu". Ứng dụng chuyển sang form tạo đơn có sẵn, điền trước dữ liệu từ nháp.
6. Người dùng kiểm tra, sửa nếu cần, rồi bấm lưu. Form gọi `POST /orders` như hiện tại, đơn được tạo ở `DRAFT`.

Nếu người dùng không bấm lưu, không có gì được ghi.

## 5. Hợp đồng dữ liệu

### 5.1 Tool mới (chỉ đọc)

`draft_order` không phải là một endpoint ghi. Nó chỉ trả về một đối tượng nháp, không gọi `createOrder`.

Đầu vào (do mô hình điền, được kiểm tra ở backend):

| Trường | Kiểu | Bắt buộc | Ghi chú |
|---|---|---|---|
| `contractId` | UUID | có | Hợp đồng phải ở trạng thái `APPROVED`. Tool tìm hợp đồng theo số hợp đồng trước, rồi lấy id |
| `orderDate` | ngày `yyyy-MM-dd` | có | Mặc định là hôm nay nếu người dùng không nêu |
| `lines[]` | mảng | có, tối thiểu 1 | Mỗi dòng: `productId`, `quantity`, `unitPrice` |

Đầu ra: đối tượng khớp với `OrderWrite` cộng phần hiển thị (tên đối tác, chi nhánh, đồng tiền, tổng tiền dự kiến, cờ `missingFields`).

### 5.2 Ràng buộc kiểm tra ở backend

- `quantity` đúng mẫu `^\d{1,15}(\.\d{1,4})?$`, như `OrderLineWrite` hiện tại.
- `unitPrice` là `Money`. Đồng tiền dòng phải khớp đồng tiền hợp đồng.
- Hợp đồng phải `APPROVED` và người dùng phải thấy được hợp đồng đó trong phạm vi chi nhánh.
- Nếu thiếu trường bắt buộc, tool trả về `missingFields` và không tạo nháp hoàn chỉnh.
- Kiểm tra số dòng tối đa (đề xuất 50) để tránh prompt quá dài.

### 5.3 Thẻ nháp trên màn hình

Thẻ hiển thị dữ liệu nháp dưới dạng văn bản, không dùng `innerHTML`. Nút "Mở để chỉnh và lưu" truyền nháp qua bộ nhớ của ứng dụng hoặc `sessionStorage`, **không** đưa dữ liệu vào URL, để tránh lộ thông tin khách hàng trong lịch sử trình duyệt.

## 6. Bảo mật

- Nháp không bao giờ được lưu ở backend. Nó chỉ tồn tại trong phiên chat và trong form đang mở.
- Không ghi nhật ký nội dung dòng hàng hay giá. Nhật ký chỉ ghi tên tool, `ok` và độ dài đầu vào, theo chính sách audit hiện có của trợ lý.
- Input đi vào tool được validate. Không nối chuỗi vào truy vấn.
- Không cho mô hình gọi `createOrder` hay bất kỳ endpoint ghi nào. Danh sách tool ghi bị loại khỏi registry của trợ lý.
- Tuân theo quy tắc dự án: kiểm tra quyền và phạm vi chi nhánh ở backend, không chỉ ẩn nút ở frontend.

## 7. Thay đổi dự kiến (chưa làm)

- `platform-service`: tool `DraftOrderTool` mới, đăng ký trong `ToolRegistry`. Test: unit cho validate, IT cho việc tool không ghi gì.
- `platform-service`: `AssistantTypes` thêm trường tùy chọn `draft` vào phản hồi chat. OpenAPI và api-client được sinh lại.
- `fe-noibo`: thẻ nháp trong `assistant-chat.component.ts`, và luồng mở form tạo đơn đã điền sẵn. Cần xác nhận form tạo đơn hiện tại trong `fe-noibo` nhận dữ liệu khởi tạo như thế nào.
- Chuỗi i18n mới trong dictionary EN, `check-i18n.mjs` phải đạt.

Mọi thay đổi trên là kế hoạch. Chưa có dòng code nào được viết.

## 8. Kiểm thử

- Unit: validate đầu vào, `missingFields`, kiểm tra đồng tiền, giới hạn số dòng.
- IT: tool không gọi `createOrder`, không ghi bảng `orders` (đếm số dòng trước và sau), trả lỗi 403 khi người dùng không có quyền đọc hợp đồng.
- Frontend: thẻ hiển thị đúng và không dùng `innerHTML`; nút mở form không đưa dữ liệu vào URL.
- Thủ công: một luồng đầy đủ từ câu hỏi đến khi đơn được lưu ở `DRAFT`.

## 9. Các điểm mở và quyết định mặc định

Người dùng duyệt thiết kế nhưng chưa trả lời bốn điểm dưới đây. Các mặc định sau là quyết định của đội triển khai, người dùng có thể đổi.

1. **Thiếu giá:** để trống và yêu cầu nhập. Không lấy giá mặc định của sản phẩm. Lý do: tránh đoán giá xuất nhập khẩu. Rủi ro nếu sai: người dùng phải nhập thêm một bước.
2. **Nhiều hợp đồng trùng:** trợ lý liệt kê các hợp đồng khớp và hỏi người dùng chọn. Không tự chọn.
3. **Giới hạn 50 dòng:** giữ mặc định 50. Rủi ro nếu sai: đơn lớn phải chia nhỏ.
4. **Form tạo đơn có nhận dữ liệu khởi tạo chưa:** chưa kiểm tra. Task đầu tiên của plan là kiểm tra. Nếu chưa có, task đó thêm cơ chế truyền nháp vào form, và phạm vi tăng thêm.

## 10. Các bước tiếp theo

Sau khi bạn phê duyệt thiết kế, bước tiếp theo là viết plan triển khai theo từng task, kèm test trước khi viết code.
