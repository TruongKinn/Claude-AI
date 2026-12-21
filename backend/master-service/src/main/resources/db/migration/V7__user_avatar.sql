-- Ảnh đại diện của người dùng (tự phục vụ qua /me/avatar). Mỗi tài khoản tối đa một ảnh.
-- Lưu tách bảng để GET /me không tải dữ liệu ảnh.
CREATE TABLE user_avatar (
    id           uuid         PRIMARY KEY,
    user_id      uuid         NOT NULL UNIQUE REFERENCES user_account (id),
    content_type varchar(20)  NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    data         bytea        NOT NULL,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    created_by   varchar(100) NOT NULL DEFAULT 'system',
    updated_at   timestamptz  NOT NULL DEFAULT now(),
    updated_by   varchar(100) NOT NULL DEFAULT 'system',
    version      bigint       NOT NULL DEFAULT 0
);
