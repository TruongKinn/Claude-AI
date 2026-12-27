/** Bản dịch tiếng Anh của các chuỗi chỉ có ở cổng đối tác. Khóa là chuỗi tiếng Việt gốc. */
export const EN_PARTNER_MESSAGES: Readonly<Record<string, string>> = {

  // Lỗi chung
  'Tài khoản của bạn không có quyền thực hiện thao tác này. Hãy liên hệ đầu mối tại Việt Nam.':
    'Your account does not have permission to do this. Please contact your Vietnam office.',
  'Không tìm thấy dữ liệu này, hoặc nó không còn thuộc công ty bạn.':
    'This record could not be found, or it no longer belongs to your company.',
  'Dữ liệu vừa được thay đổi nên chúng tôi đã tải lại. Hãy xem lại trước khi tiếp tục.':
    'This record has just changed, so we reloaded it. Please review it before continuing.',
  'Yêu cầu trước vẫn đang được xử lý. Vui lòng thử lại sau vài giây.':
    'Your previous request is still being processed. Please try again in a few seconds.',
  'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.':
    'Some of the information is not valid. Please check it and try again.',
  'Tệp lớn hơn 20 MB. Hãy chọn tệp nhỏ hơn.': 'The file is larger than 20 MB. Please choose a smaller file.',
  'Chỉ nhận tệp PDF, XLSX, PNG hoặc JPEG.': 'Only PDF, XLSX, PNG and JPEG files are accepted.',
  'Có quá nhiều yêu cầu. Vui lòng đợi một phút rồi thử lại.':
    'Too many requests. Please wait a minute and try again.',
  'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.':
    'We could not reach the server. Check your connection and try again.',
  'Đã có lỗi xảy ra. Vui lòng thử lại.': 'Something went wrong. Please try again.',

  // Xác nhận đơn
  'Xác nhận của bạn': 'Your confirmation',
  'Bạn đã xác nhận': 'Confirmed by you',
  'Đã yêu cầu sửa': 'Change requested',
  'Chờ bạn xác nhận': 'Awaiting your confirmation',
  'Hãy kiểm tra đơn hàng rồi xác nhận, hoặc cho chúng tôi biết nội dung cần sửa.':
    'Please review this order, then confirm it or tell us what needs to change.',
  'Chúng tôi đã nhận yêu cầu sửa của bạn. Bạn vẫn có thể gửi yêu cầu khác hoặc xác nhận đơn.':
    'We have received your change request. You can still send another request or confirm the order.',
  'Nội dung bạn đã gửi:': 'Your message:',
  'Gửi lúc {time}': 'Sent on {time}',
  'Xác nhận đơn hàng': 'Confirm order',
  'Yêu cầu sửa': 'Request a change',
  'Xác nhận đơn {no}?': 'Confirm order {no}?',
  'Bạn đồng ý với các dòng hàng, số lượng và giá của đơn này. Sau khi xác nhận, bạn không thể rút lại hoặc yêu cầu sửa trên cổng này.':
    'You are agreeing to the items, quantities and prices in this order. Once confirmed, you cannot withdraw it or request changes through this portal.',
  'Xác nhận, không thể hoàn tác': 'Yes, confirm order',
  'Quay lại': 'Go back',
  'Nội dung cần sửa': 'What needs to change?',
  'Ví dụ: số lượng dòng 2 phải là 40, không phải 35.': 'For example: the quantity on line 2 should be 40, not 35.',
  'Gửi yêu cầu sửa': 'Send request',
  'Hãy mô tả nội dung cần sửa.': 'Please describe what needs to change.',
  'Nội dung dài quá 1000 ký tự.': 'The message is longer than 1,000 characters.',
  'Đã ghi nhận xác nhận của bạn. Cảm ơn bạn.': 'Your confirmation has been recorded. Thank you.',
  'Đã gửi yêu cầu sửa tới bộ phận kinh doanh.': 'Your change request has been sent to our sales team.',
  'Đơn hàng vừa thay đổi nên chưa ghi nhận được phản hồi. Hãy xem lại trạng thái hiện tại của đơn.':
    'This order has just changed, so your response was not recorded. Please review its current status.',
  'Nội dung yêu cầu sửa chưa hợp lệ. Hãy nhập từ 1 đến 1000 ký tự.':
    'The change request is not valid. Please enter between 1 and 1,000 characters.',
  'Các đơn hàng của công ty bạn với chúng tôi. Mở một đơn để xem chi tiết, xác nhận hoặc yêu cầu sửa.':
    'Your company’s orders with us. Open an order to view its details, confirm it or request a change.',
  'Các đơn hàng của công ty bạn với chúng tôi. Mở một đơn để xem chi tiết.':
    'Your company’s orders with us. Open an order to view its details.',

  // Nộp chứng từ
  'Nộp chứng từ': 'Upload document',
  'Tiếp tục nộp chứng từ': 'Continue document submission',
  'Nộp lại với tệp đã sửa': 'Upload a corrected file',
  'Chứng từ của đơn hàng. Tệp tải xuống được sau khi hệ thống quét mã độc xong. Chứng từ bạn nộp sẽ được nhân viên của chúng tôi duyệt.':
    'Documents for your orders. Files can be downloaded once the malware scan is complete. Our staff review every document you submit.',
  'Chứng từ chưa nộp xong': 'Documents that need your attention',
  'Chứng từ công ty bạn đã tạo nhưng chưa nộp, hoặc bị từ chối và cần tệp mới.':
    'Documents your company started but has not submitted, or that were rejected and need a new file.',
  'Cần tệp đã sửa để nộp lại': 'Corrected file needed',
  'Chưa có tệp': 'No file yet',
  'Tệp đang được quét mã độc': 'Malware scan in progress',
  'Tệp bị chặn do nhiễm mã độc': 'File blocked: malware detected',
  'Tệp đã sạch, sẵn sàng nộp': 'File is clean and ready to submit',
  'Đang quét mã độc': 'Malware scan in progress',
  'Bị chặn: phát hiện mã độc': 'Blocked: malware detected',
  'Do công ty bạn nộp': 'Submitted by your company',
  'Đơn hàng nhận chứng từ': 'Order',
  'Không có đơn hàng nào đang nhận chứng từ.': 'None of your orders is accepting documents at the moment.',
  'Không tải được danh sách đơn hàng. Hãy đóng cửa sổ này rồi mở lại.':
    'We could not load your orders. Close this window and open it again.',
  'Chọn loại chứng từ': 'Select a document type',
  'PDF, XLSX, PNG hoặc JPEG, tối đa 20 MB.': 'PDF, XLSX, PNG or JPEG, up to 20 MB.',
  'Tệp cho lần nộp này': 'Files in this submission',
  'Các tệp trên sẽ được nộp cùng nhau. Bạn có thể thêm tệp khác.':
    'These files will be submitted together. You can add another file.',
  'Tệp này rỗng. Hãy chọn tệp khác.': 'This file is empty. Please choose another one.',
  'Tải lên và nộp': 'Upload and submit',
  'Chờ quét xong rồi nộp': 'Wait for the scan and submit',
  'Tạo chứng từ mới': 'Create a new document',
  'Về danh sách chứng từ': 'Back to documents',
  'Đã nộp chứng từ {no}. Chúng tôi sẽ duyệt và cập nhật kết quả tại danh sách chứng từ.':
    'Document {no} has been submitted. We will review it and show the result in your document list.',
  'Đã lưu nháp chứng từ {no}. Nếu đóng cửa sổ này, bạn có thể làm tiếp từ danh sách chứng từ.':
    'Draft {no} is saved. If you close this window, you can continue from your document list.',
  'Chứng từ này không thể tải tệp hoặc nộp lúc này.': 'This document cannot be edited or submitted at the moment.',
  'Đang tải chứng từ…': 'Loading document…',
  'Hãy chọn tệp để tải lên.': 'Please choose a file to upload.',
  'Tệp bị chặn vì phát hiện mã độc. Chứng từ này không nộp được nữa; hãy tạo chứng từ mới với tệp sạch.':
    'The file was blocked because malware was detected. This document can no longer be submitted; please create a new one with a clean file.',
  'Việc quét mã độc lâu hơn bình thường. Tệp đã được lưu; bạn có thể đóng cửa sổ này và nộp sau từ danh sách chứng từ.':
    'The malware scan is taking longer than usual. Your file is saved; you can close this window and submit later from your document list.',
  'Đơn hàng này không còn nhận chứng từ. Hãy chọn đơn khác.':
    'This order no longer accepts documents. Please choose another order.',
  'Chưa nộp được: cần ít nhất một tệp và mọi tệp phải đã quét sạch.':
    'Not submitted: the document needs at least one file, and every file must pass the malware scan.',
  'Không tìm thấy đơn hàng này. Hãy chọn đơn khác.': 'This order could not be found. Please choose another one.',
  'Đang tạo chứng từ…': 'Creating the document…',
  'Đang tải tệp lên…': 'Uploading your file…',
  'Đang quét mã độc. Thường mất vài giây…': 'Scanning for malware. This usually takes a few seconds…',
  'Đang nộp chứng từ…': 'Submitting the document…',

  // Tổng quan
  'Cần bạn xử lý': 'Needs your attention',
  'Đơn hàng chờ bạn xác nhận: {count}': 'Orders awaiting your confirmation: {count}',
  'Chứng từ bị từ chối cần nộp lại: {count}': 'Rejected documents to correct: {count}',
};
