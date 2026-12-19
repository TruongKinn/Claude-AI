-- V1004: khóa truy cập riêng cho từng API, và client trở thành khóa mã hóa phản hồi (tùy chọn).
-- access_key_hash: SHA-256 của khóa truy cập (x-api-key hoặc mật khẩu Basic) để xác thực.
-- access_key_enc: khóa truy cập được mã hóa bằng khóa dữ liệu của platform để quản trị xem lại được.
-- encryption_client_id: nếu có, phản hồi của API được mã hóa AES-256-GCM bằng khóa của client này.
-- api_client.key_enc: khóa mã hóa 32 byte (base64) được mã hóa khi lưu, xem lại được.
ALTER TABLE platform.api_endpoint ADD COLUMN IF NOT EXISTS access_key_hash varchar(64);
ALTER TABLE platform.api_endpoint ADD COLUMN IF NOT EXISTS access_key_enc text;
ALTER TABLE platform.api_endpoint ADD COLUMN IF NOT EXISTS encryption_client_id uuid
    REFERENCES platform.api_client (id) ON DELETE SET NULL;
ALTER TABLE platform.api_client ADD COLUMN IF NOT EXISTS key_enc text;
