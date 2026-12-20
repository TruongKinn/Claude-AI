# Quy tắc bảo mật (luôn áp dụng)

- Secret chỉ lấy từ biến môi trường hoặc kho secret. Không ghi vào code, `application*.yml`, file môi trường frontend, hay log.
- Mọi endpoint mặc định yêu cầu xác thực. Endpoint công khai phải khai báo rõ.
- Kiểm tra quyền và phạm vi chi nhánh ở backend. Ẩn nút ở frontend không phải phân quyền.
- Validate mọi input. Không nối chuỗi vào SQL, shell, đường dẫn file.
- CORS chỉ cho origin cụ thể.
- Không sửa `.env` thật. Thêm biến mới thì cập nhật `.env.example`.
- Có CVE mới trong phụ thuộc: báo cho người dùng, không tự nâng version lớn nếu không được yêu cầu.
