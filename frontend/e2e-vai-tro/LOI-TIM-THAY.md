# Lỗi giao diện tìm thấy khi test theo vai trò (2026-12-25)

Lỗi 1–9 và 12 đã sửa, test đã xanh. Mỗi mục còn lại có ít nhất một test đang đỏ. Test giữ đúng kết quả mong đợi, sửa ứng dụng xong thì test xanh.
Chạy: `npm run test:e2e:roles`, hoặc `scripts\run-e2e.bat` rồi chọn 9.
`A/` = `projects/fe-noibo/src/app/`, `S/` = `projects/shared-ui/src/lib/`, `P/` = `projects/fe-doitac/src/app/`.

## Nặng: không làm được việc hoặc lưu sai dữ liệu (đã sửa cả 9)

| # | Lỗi | Chỗ sửa | File test |
|---|---|---|---|
| 1 | Không tạo được chứng từ: nút "Tạo chứng từ nháp" mờ mãi (`form.valid` trong `computed()` không được theo dõi) | `A/logistics/documents/document-form.component.ts:356` | 20 |
| 2 | Không ghi được phiếu nhập, xuất, điều chỉnh kho: nút "Ghi kho" mờ mãi (cùng nguyên nhân) | `A/logistics/warehouse/stock-movement-form.component.ts:308` | 22 |
| 3 | Chọn đơn xong, danh sách lô hàng trên phiếu chứng từ vẫn trống (cùng nguyên nhân) | `A/logistics/documents/document-form.component.ts:368` | 20 |
| 4 | Phạm vi đồng tiền của người dùng: ô hiện trống, lưu thì gửi sai dữ liệu | `A/admin/users/user-scope-editor.component.ts:121` | 41 |
| 5 | Biểu thuế: gõ ngày rồi Enter thì lưu luôn, mất ngày vừa gõ | `A/finance/tax/tax-rate-form.component.ts:78` | 32 |
| 6 | Sửa hợp đồng có giá trị tròn: ô tiền hiện `12,000,000.` (thừa dấu chấm), sửa số là không lưu được | `S/forms/money-input.directive.ts:51` | 10 |
| 7 | Đổi chi nhánh làm việc nhưng danh sách vẫn hiện dữ liệu chi nhánh cũ (US1 kịch bản 3) | `A/branch/working-branch.store.ts` | 62 |
| 8 | Không có chỗ tạo lô hàng (FR-016), dù API đã có | `A/logistics/shipments/` | 21 |
| 9 | Ngày thanh toán mặc định là hôm qua trong khoảng 0h đến 7h sáng (dùng giờ UTC) | `A/finance/ledger/payment-form.component.ts:366` | 30 |

## Vừa: làm được nhưng vướng

| # | Lỗi | Chỗ sửa | File test |
|---|---|---|---|
| 10 | Bấm chuột không chọn được trạng thái khi sửa chi nhánh, sản phẩm (`nz-select` nằm trong `label`) | `A/catalog/branches/branch-form.component.ts`, `A/catalog/products/product-form.component.ts:124` | 40 |
| 11 | Bấm chuột không chọn được loại báo cáo (cùng nguyên nhân) | `A/reports/report-center.component.ts:127` | 61 |
| 12 (đã sửa cùng lỗi 5) | Gõ ngày rồi Enter ở Báo cáo thì gửi luôn yêu cầu xuất | `A/reports/report-center.component.ts:136` | 61 |
| 13 | Lưu danh mục, người dùng thất bại chỉ báo "Không lưu được", không nói lý do (403, 409, 422) | `partner-form`, `branch-form`, `product-form`, `user-form`: đọc `status`, phải là `httpStatus` | 40 |
| 14 | Bảo mật, Mã hóa, API common không hiện lý do lỗi từ máy chủ | `A/admin/security/otp-security.api.ts:33`, `A/admin/crypto/crypto.logic.ts:103`, `A/admin/common-api/common-api.logic.ts:237` | 52, 53 |
| 15 | Bấm "Ghi thanh toán" từ chi tiết công nợ nhưng phiếu không điền sẵn | `A/shared/form-modal.component.ts:48` | 30 |
| 16 | Sửa đơn hàng vẫn cho đổi hợp đồng (backend từ chối) | `A/trade/orders/order-form.component.ts:367` | 11 |
| 17 | Đơn AI duyệt đã hủy vẫn hiện nút "Hủy duyệt" khi lọc | `A/admin/ai-approval/ai-approval.logic.ts:125` | 50 |
| 18 | Tắt khóa API thất bại nhưng công tắc vẫn ở vị trí tắt | `A/admin/common-api/common-api-admin.component.ts:229` | 53 |
| 19 | Lý do từ chối chỉ có khoảng trắng: bấm không có gì xảy ra, không báo lỗi (chứng từ, hợp đồng, đơn hàng) | `document-approval:168`, `contract-detail:316`, `order-detail:272` | 10, 11, 20 |
| 20 | Báo "tỷ giá quá hạn" sai khi lọc xem ngày cũ | `A/finance/rates/rate-list.component.ts:169` | 31 |
| 21 | Phiếu tỷ giá chấp nhận số 0 (backend từ chối) | `A/finance/rates/rate-form.component.ts:16` | 31 |
| 22 | Cổng đối tác mở lần đầu bằng tiếng Việt, đặc tả là tiếng Anh (FR-024) | `S/i18n/xnk-i18n.ts:22` | 70 |

## Nhẹ

| # | Lỗi | Chỗ sửa | File test |
|---|---|---|---|
| 23 | Chế độ chỉ xem vẫn gõ được: người liên hệ của đối tác, dòng hàng của đơn (không có nút lưu) | `partner-form:343`, `order-form:452` | 40, 11 |
| 24 | `If-Match` của chi nhánh, sản phẩm thiếu dấu nháy (backend vẫn nhận) | `branch-form:218`, `product-form:188` | 40 |
| 25 | Đổi đối tác của tài khoản đối tác: ô cho sửa nhưng thay đổi bị bỏ | `A/admin/users/user-form.component.ts:198` | 41 |
| 26 | Bảng có dữ liệu vẫn hiện thêm khối "Trống" | các `nz-table` không truyền `nzData` | 22, 61 |
| 27 | Nút tìm kiếm trên thanh bên bấm không có tác dụng với vai trò không có quyền | `S/layout/app-shell.component.ts:116` | 61, 70 |
| 28 | LOGISTICS, THU_KHO thấy link hợp đồng nhưng không mở được | `A/trade/orders/order-detail.component.ts:152` | 11 |
| 29 | Còn chữ tiếng Việt khi chọn EN: cổng đối tác, tiêu đề tab, câu hỏi mẫu của trợ lý; "Documents" hiện thành "Document" | `P/app.routes.ts`, `P/layout/form-modal.component.ts:45`, `S/forms/page-size.component.ts:30`, `messages.screens.en.ts:392`, `assistant-chat:416` | 61, 62, 70 |

## Nghi ngờ khi đọc code, chưa có test

- Khóa idempotency không đổi sau khi máy chủ báo lỗi, nên gửi lại phiếu thanh toán, đối soát, biểu thuế đã sửa có thể bị từ chối. Cần thử với backend thật.
- Chứng từ bị từ chối: tệp tải lên lại có thể không hiện cho tới khi nộp, vì giao diện và backend tính phiên bản khác nhau.
- KE_TOAN có `stock:read` nhưng không có `warehouse:read`, nên có thể chỉ thấy mã thay vì tên kho.
