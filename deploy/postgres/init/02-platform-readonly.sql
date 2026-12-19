-- API common động (platform-service) được SELECT mọi bảng của các schema nghiệp vụ.
-- Chạy bằng superuser. Với DB đã có sẵn, chạy lại file này (idempotent).
-- Lý do: migration V1002 của platform-service chạy bằng xnk_platform nên không GRANT được trên schema của role khác.
DO $$
DECLARE
    pair text[];
BEGIN
    FOREACH pair SLICE 1 IN ARRAY ARRAY[['master','xnk_master'],['trade','xnk_trade'],['logistics','xnk_logistics'],
                                        ['finance','xnk_finance']]
    LOOP
        EXECUTE format('GRANT USAGE ON SCHEMA %I TO xnk_platform', pair[1]);
        EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO xnk_platform', pair[1]);
        -- Bảng tạo sau này (Flyway chạy bằng chủ schema) cũng tự được SELECT.
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I GRANT SELECT ON TABLES TO xnk_platform',
                       pair[2], pair[1]);
    END LOOP;
END
$$;
