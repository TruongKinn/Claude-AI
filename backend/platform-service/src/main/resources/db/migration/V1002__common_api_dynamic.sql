-- V1002: API common động. Mỗi dòng api_endpoint có thể mang câu SQL (SELECT) và câu COUNT; gateway chạy SQL đó khi gọi.
-- Dòng cũ (ping) không có sql_data nên vẫn là API cố định trong code.
ALTER TABLE platform.api_endpoint ADD COLUMN IF NOT EXISTS sql_data  text;
ALTER TABLE platform.api_endpoint ADD COLUMN IF NOT EXISTS sql_count text;

DO $$
DECLARE
    s text;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_platform') THEN
        GRANT INSERT, UPDATE, DELETE ON platform.api_endpoint TO xnk_platform;
        -- Cho phép SELECT mọi bảng của mọi schema nghiệp vụ (yêu cầu của màn cấu hình API).
        FOR s IN SELECT nspname FROM pg_namespace
                 WHERE nspname NOT LIKE 'pg\_%' AND nspname <> 'information_schema'
        LOOP
            BEGIN
                EXECUTE format('GRANT USAGE ON SCHEMA %I TO xnk_platform', s);
                EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO xnk_platform', s);
            EXCEPTION WHEN insufficient_privilege THEN
                RAISE WARNING 'Không cấp được SELECT cho schema %: cần chủ schema chạy GRANT thủ công', s;
            END;
        END LOOP;
    END IF;
END
$$;
