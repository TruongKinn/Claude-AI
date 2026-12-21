-- Xóa dữ liệu mẫu hộp duyệt do approval-inbox-demo.sql tạo (nhận diện theo HD-DEMO-AP-* và DH-DEMO-AP-*).
-- Cách chạy (từ thư mục gốc repo):
--   docker exec -i xnk-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < deploy/seed/approval-inbox-demo-clean.sql
\set ON_ERROR_STOP on
BEGIN;
DELETE FROM trade.order_line WHERE order_id IN (SELECT id FROM trade.trade_order WHERE no LIKE 'DH-DEMO-AP-%');
DELETE FROM trade.trade_order WHERE no LIKE 'DH-DEMO-AP-%';
DELETE FROM trade.contract_approval WHERE contract_id IN (SELECT id FROM trade.contract WHERE no LIKE 'HD-DEMO-AP-%');
DELETE FROM trade.contract WHERE no LIKE 'HD-DEMO-AP-%';
COMMIT;
