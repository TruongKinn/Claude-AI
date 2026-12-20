# Soạn nháp đơn hàng qua Trợ lý XNK: Plan triển khai

> **Cho người thực thi:** làm theo từng task, viết test trước. Các bước dùng checkbox `- [ ]`.

**Mục tiêu:** trợ lý soạn bản nháp đơn hàng từ câu mô tả, hiện thẻ nháp trong khung chat, người dùng mở form tạo đơn đã điền sẵn và tự lưu ở `DRAFT`.

**Kiến trúc:** một tool chỉ đọc mới `draft_order` trong `platform-service` trả về đối tượng nháp, không ghi gì. Phản hồi chat thêm trường `draft` tùy chọn. Frontend hiển thị thẻ và truyền nháp sang form tạo đơn qua `sessionStorage`, không đưa vào URL.

**Tech stack:** Spring Boot 4 / Java 21 (`platform-service`), Angular 22 (`fe-noibo`, ng-zorro, Vitest), OpenAPI, Testcontainers cho IT.

**Thiết kế:** `docs/superpowers/specs/2026-12-20-order-draft-design.md`

## Ràng buộc chung

- Tool không được gọi `createOrder` hay bất kỳ endpoint ghi nào. Không thêm quyền mới: chỉ đọc hợp đồng, đơn, sản phẩm.
- Backend kiểm tra quyền và phạm vi chi nhánh, đối tác, đồng tiền. Không chỉ ẩn nút ở frontend.
- Không ghi nội dung dòng hàng hay giá vào nhật ký. Chỉ ghi tên tool, `ok`, độ dài đầu vào.
- Nháp không lưu ở backend. Không đưa dữ liệu nháp vào URL.
- Quy tắc `OrderLineWrite`: `quantity` đúng mẫu `^\d{1,15}(\.\d{1,4})?$`, `productId` và `unitPrice` bắt buộc.
- Hợp đồng phải `APPROVED`. Đồng tiền dòng khớp đồng tiền hợp đồng.
- Giới hạn 50 dòng hàng (mặc định đã ghi trong thiết kế mục 9).
- Thiếu giá thì để trống, không lấy giá mặc định (mục 9).
- Nhiều hợp đồng trùng thì liệt kê và hỏi, không tự chọn (mục 9).
- Không sửa migration Flyway đã commit. Thêm biến môi trường mới thì cập nhật `.env.example` (không đọc `.env` thật).
- Không commit, không push, nếu chưa được yêu cầu.

## Task 1: Kiểm tra form tạo đơn có nhận dữ liệu khởi tạo không

Đây là điều kiện để biết phạm vi frontend (mục 9.4 thiết kế).

- [ ] **Bước 1:** tìm màn hình tạo đơn trong `frontend/projects/fe-noibo/src/app/` (tìm theo `createOrder` hoặc route `don-hang`). Ghi lại file và cách form khởi tạo giá trị.
- [ ] **Bước 2:** ghi kết quả vào `.superpowers/sdd/2026-12-20-order-draft/task-1-findings.md`: form có đọc dữ liệu khởi tạo từ `sessionStorage` hay route state không.
- [ ] **Quyết định:** nếu form đã có cơ chế nhận dữ liệu, dùng lại. Nếu chưa, Task 5 bao gồm việc thêm cơ chế đó.

Hoàn thành khi: có file findings và biết rõ Task 5 cần làm gì.

## Task 2: Tool `draft_order` (backend, chỉ đọc)

**File:**
- Tạo: `backend/platform-service/src/main/java/vn/xnk/platform/assistant/tools/DraftOrderTool.java`
- Sửa: `backend/platform-service/src/main/java/vn/xnk/platform/assistant/ToolRegistry.java` (hoặc nơi đăng ký tool hiện có)
- Test: `backend/platform-service/src/test/java/vn/xnk/platform/assistant/tools/DraftOrderToolTest.java`

**Giao diện:**
- Đầu vào: `contractNo` (chuỗi, tìm hợp đồng theo số), `orderDate` (`yyyy-MM-dd`, mặc định hôm nay), `lines[]` (`productId`, `quantity`, `unitPrice`).
- Đầu ra: nháp khớp `OrderWrite` cộng `missingFields`, tên đối tác, chi nhánh, đồng tiền, tổng tiền dự kiến.
- Tool dùng `ReadOnlyGetTool` như các tool hiện có, không dùng POST.

**Các bước:**
- [ ] **Bước 1: test trước.** Viết test: thiếu `lines` thì `missingFields` chứa `lines`; `quantity` sai mẫu thì bị từ chối; thiếu `unitPrice` thì `missingFields` chứa `unitPrice`; hợp đồng không `APPROVED` thì báo lỗi; trên 50 dòng thì từ chối; nhiều hợp đồng trùng số thì trả danh sách ứng viên, không chọn.
- [ ] **Bước 2:** chạy test để thấy đỏ. Lệnh: `cd backend && ./mvnw -pl platform-service test -Dspring-boot.repackage.skip=true -Dtest=DraftOrderToolTest`.
- [ ] **Bước 3:** cài đặt tool tối thiểu để test xanh.
- [ ] **Bước 4:** đăng ký tool. Test `ToolWiringTest` và `ToolRegistryTest` phải cập nhật số lượng tool.
- [ ] **Bước 5:** chạy lại test và báo kết quả.

Hoàn thành khi: test xanh, không có nhánh ghi nào trong tool.

## Task 3: Không có ghi dữ liệu (kiểm thử tích hợp)

**File:**
- Test: `backend/platform-service/src/test/java/vn/xnk/platform/assistant/DraftOrderNoWriteIT.java` (kế thừa `AbstractPlatformIT`)

**Các bước:**
- [ ] **Bước 1: test trước.** Đếm số dòng bảng `orders` và `order_lines` trước và sau khi gọi chat yêu cầu nháp. Kỳ vọng không đổi. Thêm một ca 403 khi người dùng không có quyền đọc hợp đồng.
- [ ] **Bước 2:** chạy test để thấy đỏ (chưa có tool thì đỏ vì không có nháp), rồi xanh sau Task 2.
- [ ] **Bước 3:** chạy `cd backend && ./mvnw -pl platform-service verify -Dspring-boot.repackage.skip=true -Dit.test=DraftOrderNoWriteIT -Dtest=NoSuch -Dsurefire.failIfNoSpecifiedTests=false`.

Hoàn thành khi: IT xanh và số dòng không đổi.

## Task 4: Trường `draft` trong phản hồi chat và hợp đồng API

**File:**
- Sửa: `AssistantTypes.java` (thêm `draft` tùy chọn vào `ChatAnswer`), `AssistantService.java` (trả nháp khi tool `draft_order` thành công)
- Sửa: `specs/001-xnk-trade-management/contracts/openapi/platform-service.yaml` (schema `AssistantDraftOrder`)
- Sinh lại: `cd frontend && npm run generate:api-client`, chỉ giữ phần thay đổi của assistant (bỏ thay đổi thừa như Task 3 trước đã làm)
- Test: `AssistantServiceTest` (thêm ca có nháp và ca không có nháp)

**Các bước:**
- [ ] **Bước 1: test trước.** Ca có nháp: `ChatAnswer.draft` không null và đúng nội dung. Ca không nháp: `draft` là null, JSON không có trường rỗng gây nhầm.
- [ ] **Bước 2:** chạy test thấy đỏ, cài đặt, chạy lại xanh.
- [ ] **Bước 3:** cập nhật OpenAPI, sinh lại api-client, kiểm tra `PlatformContractConformanceIT` không có lỗi mới (lỗi `/admin/common-api` có sẵn thì bỏ qua và ghi chú).

Hoàn thành khi: test backend xanh và api-client có `AssistantDraftOrder`.

## Task 5: Thẻ nháp và mở form tạo đơn (frontend)

**File:**
- Sửa: `frontend/projects/fe-noibo/src/app/assistant/assistant-chat.component.ts` (thẻ nháp)
- Sửa: `assistant.logic.ts` (hàm thuần tạo payload nháp và kiểm tra `missingFields`)
- Test: `assistant.logic.unit.spec.ts` (thêm ca)
- Sửa: màn hình tạo đơn (file đã tìm ở Task 1) để đọc nháp từ `sessionStorage` khi có

**Các bước:**
- [ ] **Bước 1: test trước.** Hàm thuần: nháp đủ thì payload hợp lệ; `missingFields` không rỗng thì nút mở bị vô hiệu; nháp không hợp lệ không ghi `sessionStorage`.
- [ ] **Bước 2:** chạy `cd frontend && npm run test:unit -- assistant` thấy đỏ, cài đặt, xanh.
- [ ] **Bước 3:** thẻ dùng văn bản (không `innerHTML`). Nút "Mở để chỉnh và lưu" ghi nháp vào `sessionStorage`, rồi điều hướng tới form tạo đơn, **không** đưa dữ liệu vào URL.
- [ ] **Bước 4:** nếu Task 1 cho biết form chưa nhận nháp, thêm đọc `sessionStorage` một lần khi khởi tạo và xóa khóa sau khi đọc.
- [ ] **Bước 5:** chuỗi i18n mới vào dictionary EN, chạy `node scripts/check-i18n.mjs`.
- [ ] **Bước 6:** chạy `npm run test:unit` (chỉ được fail lỗi có sẵn `xnk-i18n.spec.ts:35`), và `npx ng build fe-noibo`.

Hoàn thành khi: test xanh, build thành công, i18n sạch.

## Task 6: Rà soát và kiểm tra cuối

- [ ] **Bước 1:** một reviewer đọc toàn bộ diff theo thiết kế, tập trung vào: tool không ghi, không lộ nội dung vào nhật ký, không có dữ liệu nháp trong URL, kiểm tra phạm vi chi nhánh ở backend.
- [ ] **Bước 2:** sửa các lỗi thật, chạy lại test liên quan.
- [ ] **Bước 3:** báo cáo lệnh đã chạy và kết quả đầy đủ. Ghi rõ những gì chưa kiểm chứng trong trình duyệt thật (luồng mở form và lưu đơn).

Hoàn thành khi: test backend và frontend đạt, báo cáo có lệnh và kết quả.

## Việc người dùng cần làm sau khi plan xong

- Xác nhận lại bốn quyết định mặc định ở mục 9 của thiết kế, hoặc đổi nếu không đồng ý.
- Quyết định có commit không. Mình chưa commit.
