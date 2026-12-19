-- V1001 (sau V1000 của xnk-common, nên không dùng V4): quyền cho vai trò ứng dụng (xnk_platform, khớp DB_USERNAME mặc định) trên các bảng API common của V3.
-- Tách thành migration riêng vì V3 có thể đã được áp dụng; Flyway không cho sửa file đã chạy.
-- Chỉ cấp đúng quyền mà ApiGatewayRepository cần. Chỉ áp dụng khi vai trò đã tồn tại.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_platform') THEN
        GRANT USAGE ON SCHEMA platform TO xnk_platform;
        GRANT SELECT, INSERT, UPDATE ON platform.api_client TO xnk_platform;
        GRANT SELECT, UPDATE ON platform.api_endpoint TO xnk_platform;
        GRANT SELECT, INSERT, DELETE ON platform.api_call_log TO xnk_platform;
        GRANT USAGE, SELECT ON SEQUENCE platform.api_call_log_id_seq TO xnk_platform;
    END IF;
END
$$;
