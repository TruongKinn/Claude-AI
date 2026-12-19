-- V1003: API động gọi bằng POST với khóa là UUID, và cấu hình cột cần giải mã.
-- Mỗi dòng api_endpoint có id (uuid). API động (có sql_data) được gọi bằng POST /api/common/v1/{id};
-- API cố định (ping) vẫn gọi theo mã. decrypt_columns là danh sách tên cột kết quả (ngăn cách bằng dấu phẩy)
-- mà gateway giải mã (enc:v1:...) trước khi trả JSON.
ALTER TABLE platform.api_endpoint ADD COLUMN IF NOT EXISTS id uuid;
UPDATE platform.api_endpoint SET id = gen_random_uuid() WHERE id IS NULL;
ALTER TABLE platform.api_endpoint ALTER COLUMN id SET NOT NULL;
ALTER TABLE platform.api_endpoint ALTER COLUMN id SET DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS ux_api_endpoint_id ON platform.api_endpoint (id);

ALTER TABLE platform.api_endpoint ADD COLUMN IF NOT EXISTS decrypt_columns text;

UPDATE platform.api_endpoint
   SET method = 'POST', path = '/api/common/v1/' || id
 WHERE sql_data IS NOT NULL;
