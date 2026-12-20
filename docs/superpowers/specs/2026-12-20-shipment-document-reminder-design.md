# Nhắc chứng từ thiếu cho lô hàng sắp đến hạn

Trạng thái: nháp, chờ người dùng duyệt trước khi lập kế hoạch.

## Mục đích (why)

Lô hàng trễ giấy tờ thường chỉ được phát hiện khi hàng đã cập cảng, khi đó phát sinh phí lưu bãi và trễ thông quan. Hệ thống hiện chỉ kiểm tra thiếu chứng từ khi có người mở từng lô, và chỉ báo thiếu tờ khai khi lô đã vào bước thông quan. Mục tiêu: báo trước để người lập chứng từ kịp xử lý.

Kịch bản làm mốc: lô đường biển còn 5 ngày tới ETA, tờ khai hải quan chưa lập, người lập đang chờ đối tác gửi vận đơn gốc.

## Mục tiêu

- Mỗi sáng hệ thống rà các lô chưa đến nơi, và nhắc khi còn thiếu chứng từ bắt buộc trong **5 ngày** trước ETA.
- Nhắc người lập của từng loại chứng từ còn thiếu, không gửi cho cả chi nhánh.
- Khi đã quá ETA mà chứng từ vẫn chưa được duyệt, nhắc thêm người phụ trách lô (logistics) và Giám đốc XNK trong chi nhánh.
- Danh sách lô hàng có cột "thiếu giấy" để xem nhanh.
- ETA được sửa khi lô đã đi, mỗi lần sửa ghi lịch sử.

## Không mục tiêu

- Không tự đổi trạng thái lô hoặc chứng từ.
- Không gửi nhắc lại nhiều lần trong ngày cho cùng một việc (một lần mỗi ngày tối đa cho mỗi lô và loại giấy).
- Không tích hợp với hệ thống hải quan hay hãng tàu.

## Ràng buộc

- Quy tắc kiểm tra chứng từ đã có ở `ShipmentDocumentChecklist` (logistics-service), dùng lại được.
- Job theo mẫu `JobSpec` và `BatchSupport` đang có trong logistics-service, chạy được lại từ điểm dừng và không chạy trùng.
- Thông báo đi qua `NotificationConsumer` (platform-service). Mẫu thông báo mới phải có bản tiếng Việt và tiếng Anh.
- Quyền và phạm vi chi nhánh áp dụng như hiện tại (FR-004, FR-017).
- Không sửa migration Flyway đã commit; thay đổi schema phải tạo file V mới.

## Các cách làm đã cân nhắc

1. **Job quét hằng ngày (đã chọn).** Dễ kiểm soát, dùng lại job có sẵn. Có thể trễ tối đa một ngày.
2. Chỉ hiện cảnh báo trên màn hình. Không đủ vì không ai xem thì vẫn bỏ sót.
3. Gửi ngay khi có thay đổi. Không hợp vì ETA ít đổi đột ngột và thiếu giấy không sinh sự kiện.

## Thiết kế

- **Job `shipment-document-reminder`**, chạy mỗi sáng theo múi giờ `Asia/Ho_Chi_Minh`. Với mỗi lô chưa DELIVERED, CLOSED hoặc CANCELLED, lấy kết quả `ShipmentDocumentChecklist` và xác định:
  - Còn ≤ 5 ngày tới ETA và có BLOCKER do thiếu hoặc chưa duyệt: nhắc người lập của loại giấy đó.
  - Quá ETA và vẫn có BLOCKER: nhắc người phụ trách lô và người có `document:approve` trong chi nhánh.
- **Tờ khai hải quan** được coi là bắt buộc từ lúc còn 5 ngày trước ETA, không đợi đến bước thông quan. Đây là thay đổi so với quy tắc hiện tại, cần chỉnh `CUSTOMS_REQUIRED` hoặc tách một tập quy tắc riêng cho việc nhắc.
- **Chống nhắc lặp:** lưu bảng `shipment_reminder_log` (lô, loại giấy, ngày nhắc, người nhận) với khóa duy nhất, tránh gửi trùng khi job chạy lại.
- **Sửa ETA sau khi đi:** cho phép cập nhật `eta` khi lô ở trạng thái IN_TRANSIT hoặc ARRIVED, ghi bản ghi lịch sử (giá trị cũ, mới, người sửa, lúc sửa). Hiện code chỉ cho sửa khi PLANNED hoặc BOOKED.
- **Mẫu thông báo mới:** `shipment.document_missing`, và `shipment.overdue_documents`.
- **Cột "thiếu giấy"** trên `shipment-list`, lấy từ kết quả checklist.

## Phần còn lại để người lập kế hoạch quyết

- Thiết kế bảng `shipment_reminder_log` và file migration V mới (số phiên bản cụ thể).
- Cách lưu lịch sử sửa ETA: bảng riêng hay dùng `shipment_status_history`.
- Có cần kiểm thử e2e cho job và cột mới không (theo quy trình, nên có).

## Các điểm tôi chọn (cần bạn xem lại)

- Mốc 5 ngày trước ETA: do bạn chọn.
- Nhắc quá ETA gửi cho logistics và Giám đốc XNK.
- Một lần nhắc tối đa mỗi ngày cho mỗi việc.
