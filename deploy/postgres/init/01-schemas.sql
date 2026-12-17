-- Khởi tạo schema và role cho hệ thống XNK (research.md R3, plan.md Storage, gate G4).
-- Chạy một lần khi volume PostgreSQL còn trống, qua docker-entrypoint-initdb.d.
--
-- Mật khẩu KHÔNG nằm trong file này. Mỗi role lấy mật khẩu từ biến môi trường
-- của container postgres (khai báo trong deploy/.env, mẫu ở deploy/.env.example):
--   XNK_DB_PASSWORD_MASTER, XNK_DB_PASSWORD_TRADE, XNK_DB_PASSWORD_LOGISTICS,
--   XNK_DB_PASSWORD_FINANCE, XNK_DB_PASSWORD_PLATFORM
-- Thiếu biến nào thì script dừng (ON_ERROR_STOP), không tạo role với mật khẩu rỗng.
--
-- Mô hình quyền:
--   * Mỗi schema có một owner là role riêng; role đó toàn quyền trên schema của mình.
--   * Không role nào có quyền trên schema của service khác (không đọc chéo, không ghi chéo).
--   * PUBLIC không có quyền trên bất kỳ schema nghiệp vụ nào.

\set ON_ERROR_STOP on

\getenv xnk_pw_master XNK_DB_PASSWORD_MASTER
\getenv xnk_pw_trade XNK_DB_PASSWORD_TRADE
\getenv xnk_pw_logistics XNK_DB_PASSWORD_LOGISTICS
\getenv xnk_pw_finance XNK_DB_PASSWORD_FINANCE
\getenv xnk_pw_platform XNK_DB_PASSWORD_PLATFORM

-- Tạo role đăng nhập, mỗi service một role. Bỏ qua nếu đã tồn tại.
SELECT format('CREATE ROLE xnk_master LOGIN PASSWORD %L', :'xnk_pw_master')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_master') \gexec

SELECT format('CREATE ROLE xnk_trade LOGIN PASSWORD %L', :'xnk_pw_trade')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_trade') \gexec

SELECT format('CREATE ROLE xnk_logistics LOGIN PASSWORD %L', :'xnk_pw_logistics')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_logistics') \gexec

SELECT format('CREATE ROLE xnk_finance LOGIN PASSWORD %L', :'xnk_pw_finance')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_finance') \gexec

SELECT format('CREATE ROLE xnk_platform LOGIN PASSWORD %L', :'xnk_pw_platform')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_platform') \gexec

-- Năm schema, mỗi schema thuộc đúng một role.
CREATE SCHEMA IF NOT EXISTS master AUTHORIZATION xnk_master;
CREATE SCHEMA IF NOT EXISTS trade AUTHORIZATION xnk_trade;
CREATE SCHEMA IF NOT EXISTS logistics AUTHORIZATION xnk_logistics;
CREATE SCHEMA IF NOT EXISTS finance AUTHORIZATION xnk_finance;
CREATE SCHEMA IF NOT EXISTS platform AUTHORIZATION xnk_platform;

-- Khóa quyền mặc định của PUBLIC trên các schema nghiệp vụ.
REVOKE ALL ON SCHEMA master, trade, logistics, finance, platform FROM PUBLIC;

-- Mỗi role: chỉ USAGE và CREATE trên schema của mình, search_path trỏ vào schema đó.
GRANT USAGE, CREATE ON SCHEMA master TO xnk_master;
GRANT USAGE, CREATE ON SCHEMA trade TO xnk_trade;
GRANT USAGE, CREATE ON SCHEMA logistics TO xnk_logistics;
GRANT USAGE, CREATE ON SCHEMA finance TO xnk_finance;
GRANT USAGE, CREATE ON SCHEMA platform TO xnk_platform;

ALTER ROLE xnk_master SET search_path = master;
ALTER ROLE xnk_trade SET search_path = trade;
ALTER ROLE xnk_logistics SET search_path = logistics;
ALTER ROLE xnk_finance SET search_path = finance;
ALTER ROLE xnk_platform SET search_path = platform;

-- Thu hồi quyền tạo đối tượng trên schema public (mặc định PostgreSQL 15 trở đi đã bỏ, đặt lại cho chắc).
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
