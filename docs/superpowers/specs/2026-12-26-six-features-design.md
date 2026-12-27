# Thiết kế: sáu chức năng bổ sung cho XNK

Ngày: 2026-12-26. Trạng thái: người dùng yêu cầu làm tất cả ("làm tất cả luôn lên plan rồi implement"). Các quy tắc nghiệp vụ ghi **[mặc định]** do người thiết kế chọn, cần bộ phận nghiệp vụ rà lại.

## Mục đích

Hệ thống đã theo dõi giao dịch từ hợp đồng tới công nợ, nhưng chưa báo trước các mốc gây mất tiền (nợ quá hạn, phí lưu container, hạn L/C), chưa cho biết đơn nào có lãi, và đối tác vẫn phải trao đổi qua email.

## Cách làm đã cân nhắc

1. **Đặt mỗi chức năng vào service sở hữu dữ liệu, trao đổi qua sự kiện (chọn).** Đúng kiến trúc hiện có, không thêm hạ tầng.
2. Một service mới "monitoring" gom mọi cảnh báo: thêm schema, deploy, và phải sao chép dữ liệu của mọi service.
3. Tính ở frontend từ các API sẵn có: không nhắc được khi không ai mở màn hình.

## F1. Điều khoản thanh toán, nhắc nợ, tuổi nợ (trade, finance)

- Hợp đồng có 0 đến 10 dòng điều khoản: `percent` (> 0, tối đa 2 số lẻ, tổng đúng 100), `trigger` (`ORDER_DATE`, `BL_DATE`, `ARRIVAL_DATE`), `days` (0..365). Sửa cùng luồng sửa hợp đồng hiện có.
- `order.approved` mang theo `paymentTerms` tại thời điểm duyệt. Finance tách công nợ thành từng đợt; làm tròn HALF_UP theo đơn vị nhỏ nhất của đồng tiền (VND 0, USD 2 số lẻ) để khách trả được đúng số, đợt cuối nhận phần dư để tổng đúng bằng giá trị đơn.
- Không có điều khoản: một khoản như cũ, `dueDate` trống.
- `ORDER_DATE`: có hạn ngay. `BL_DATE`: hạn được điền khi lô hàng **đầu tiên** của đơn sang `IN_TRANSIT`, tính từ `atd` (thiếu thì ngày xảy ra sự kiện). `ARRIVAL_DATE`: tương tự với `ARRIVED` và `ata`. Hạn đã có thì không ghi đè. **[mặc định]**
- Kế toán sửa được hạn (có lý do, có kiểm toán) để xử lý công nợ cũ.
- Job mỗi sáng: `DUE_SOON` một lần khi còn 1–7 ngày, `DUE_TODAY` một lần, `OVERDUE` ở ngày quá hạn thứ 1 rồi mỗi 7 ngày. Khoản tất toán hoặc hủy thì không nhắc. **[mặc định]**
- Báo cáo tuổi nợ theo đối tác và đồng tiền: chưa đến hạn, 1–30, 31–60, 61–90, trên 90, chưa có hạn. Không cộng gộp khác đồng tiền.
- Đối soát ngân hàng theo số đơn phải phân bổ lần lượt qua các đợt (hạn sớm trước, chưa có hạn sau cùng).

## F2. Phí lưu container và lưu bãi (logistics)

- Lô hàng có: số ngày miễn phí demurrage và detention, đơn giá/ngày mỗi loại, đồng tiền.
- Container có ngày lấy khỏi cảng (`gateOutDate`) và ngày trả vỏ (`emptyReturnedDate`).
- **Demurrage** tính từ `ata`: ngày miễn phí cuối = ngày `ata` + số ngày miễn phí − 1; dừng khi `gateOutDate`. **Detention** tính từ `gateOutDate`: ngày miễn phí cuối = `gateOutDate` + số ngày miễn phí − 1; dừng khi `emptyReturnedDate`. Số ngày tính phí = max(0, ngày dừng hoặc hôm nay − ngày miễn phí cuối). **[mặc định]** Hãng tàu tính khác nhau và thường có bậc giá; bản này dùng một đơn giá phẳng.
- Job mỗi sáng: nhắc khi còn từ 3 ngày đến 0 ngày, và mỗi ngày khi đã quá. Mỗi container, mỗi loại phí tối đa một nhắc mỗi ngày.
- Chỉ áp cho lô `SEA`. Danh sách rủi ro trên một màn hình.

## F3. Giá vốn và lãi/lỗ theo đơn (finance)

- Kế toán ghi chi phí theo đơn: `FREIGHT`, `INSURANCE`, `PORT`, `CUSTOMS_FEE`, `TRUCKING`, `STORAGE`, `OTHER`; đồng tiền bất kỳ, quy đổi VND theo tỷ giá ngày chi phí. Không sửa, chỉ hủy có lý do.
- **Giá vốn đơn nhập** = tiền hàng + chi phí phân bổ theo giá trị dòng + thuế nhập khẩu (bản FINAL, chưa có thì ESTIMATE). VAT không tính vào vì được khấu trừ. **[mặc định]**
- **Lãi/lỗ đơn xuất** = doanh thu − giá vốn − chi phí của đơn. Giá vốn một sản phẩm là bình quân gia quyền các đơn nhập cùng chi nhánh có ngày đơn không sau ngày đơn xuất. **[mặc định]** Đây là số liệu quản trị, không phải sổ kế toán. Sản phẩm không có giá nhập thì `complete=false` và không hiện biên lợi nhuận.
- Đơn duyệt trước khi có chức năng này không có dòng hàng ở finance: trả `complete=false`, không đoán.

## F4. Đối tác thao tác trên cổng (trade, logistics, fe-doitac)

- Đối tác xác nhận đơn hoặc yêu cầu sửa (bắt buộc ghi chú) khi đơn `APPROVED` hoặc `IN_FULFILLMENT`. `CONFIRMED` là trạng thái cuối. Không chặn luồng nội bộ. Nhân viên kinh doanh của chi nhánh nhận thông báo.
- Đối tác tạo, tải tệp và nộp chứng từ của mình qua endpoint riêng; không được đụng chứng từ nội bộ, không nộp được tờ khai hải quan. Tệp vẫn qua quét mã độc, chứng từ vẫn do nhân viên duyệt. Chứng từ có `source` = `INTERNAL` hoặc `PARTNER`.

## F5. AI đọc và đối chiếu chứng từ (platform)

- Chỉ hóa đơn thương mại và phiếu đóng gói. AI chỉ **trích** dữ liệu thành JSON; so sánh do code Java làm.
- So với đơn: số lượng, đơn giá, thành tiền, tổng, đồng tiền; so chéo hóa đơn với phiếu đóng gói đã đối chiếu của cùng đơn. Kết quả chỉ để tham khảo: không đổi trạng thái chứng từ, không tự duyệt.
- Gọi logistics và trade bằng token của người dùng nên giữ nguyên phân quyền.
- **Tắt mặc định** (`DOCUMENT_CHECK_ENABLED=false`) vì tính năng gửi nội dung chứng từ ra nhà cung cấp AI bên ngoài.
- Nội dung tệp là dữ liệu, không phải chỉ dẫn; lời gọi trích dữ liệu không kèm công cụ.

## F6. L/C (trade)

- L/C gắn hợp đồng (tùy chọn gắn một đơn), đồng tiền theo hợp đồng.
- Trạng thái: `DRAFT → ISSUED → PRESENTED → ACCEPTED → PAID`; `PRESENTED → DISCREPANT → PRESENTED`; `CANCELLED` từ `DRAFT` hoặc `ISSUED`. Sửa được ở `DRAFT` và `ISSUED`.
- Hạn xuất trình = ngày sớm hơn giữa ngày hết hạn và ngày giao hàng + `presentationDays` (mặc định 21). Ngày giao hàng tự điền từ lô hàng đầu tiên sang `IN_TRANSIT`: L/C gắn đúng đơn đó, hoặc hợp đồng chỉ có đúng một L/C `ISSUED` không gắn đơn. Có thể nhập tay.
- Nhắc khi còn 7, 3, 1, 0 ngày: hạn giao hàng (`ISSUED`, chưa giao), hạn xuất trình (`ISSUED` hoặc `DISCREPANT`, đã giao), ngày hết hạn (`ISSUED` hoặc `DISCREPANT`). Bỏ lỡ một mốc thì ngày chạy kế tiếp gửi mốc gần nhất.

## Quyền mới **[mặc định]**

| Quyền | Vai trò |
|---|---|
| `lc:read` | Giám đốc, Kinh doanh, Chứng từ, Kế toán |
| `lc:manage` | Chứng từ, Kế toán |
| `order:confirm` | Đối tác |
| `document:partner_submit` | Đối tác |

## Không làm

Gửi email đòi nợ cho đối tác; lãi chậm trả; chặn đơn của đối tác nợ quá hạn; bậc giá lưu container; kết nối hãng tàu, ngân hàng, hải quan; sổ giá vốn kế toán; AI tự duyệt chứng từ.
