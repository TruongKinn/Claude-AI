-- Database và role cho Keycloak (xnk-internal, xnk-partner). Chạy cùng lần khởi tạo với 01-schemas.sql.
-- Mật khẩu lấy từ XNK_DB_PASSWORD_KEYCLOAK trong môi trường container postgres (deploy/.env).
-- Keycloak tự tạo schema trong database này khi khởi động; không dùng chung database với các service XNK.

\set ON_ERROR_STOP on

\getenv xnk_pw_keycloak XNK_DB_PASSWORD_KEYCLOAK

SELECT format('CREATE ROLE xnk_keycloak LOGIN PASSWORD %L', :'xnk_pw_keycloak')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_keycloak') \gexec

SELECT 'CREATE DATABASE keycloak OWNER xnk_keycloak'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'keycloak') \gexec

REVOKE ALL ON DATABASE keycloak FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE keycloak TO xnk_keycloak;
