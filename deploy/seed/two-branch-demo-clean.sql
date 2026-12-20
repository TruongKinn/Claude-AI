-- Xóa dữ liệu mẫu hai chi nhánh do two-branch-demo.sql tạo (nhận diện theo *-DEMO-HCM-*, kho HN-KHO-01 / HCM-KHO-01).
-- Bảng chỉ thêm (stock_movement, shipment_status_history, document_status_history) bị trigger chặn xóa,
-- nên dữ liệu kho và chứng từ HCM chỉ xóa được bằng cách làm việc với DBA; script này không xóa các bảng đó.
\set ON_ERROR_STOP on
BEGIN;
DELETE FROM logistics.stock_balance WHERE warehouse_id IN (SELECT id FROM logistics.warehouse WHERE code IN ('HN-KHO-01', 'HCM-KHO-01'));
DELETE FROM logistics.document WHERE no LIKE 'CT-DEMO-HCM-%';
DELETE FROM logistics.container WHERE shipment_id IN (SELECT id FROM logistics.shipment WHERE no LIKE 'LH-DEMO-HCM-%');
DELETE FROM logistics.shipment WHERE no LIKE 'LH-DEMO-HCM-%';
DELETE FROM logistics.ref_order WHERE no LIKE 'DH-DEMO-HCM-%';
DELETE FROM trade.order_line WHERE order_id IN (SELECT id FROM trade.trade_order WHERE no LIKE 'DH-DEMO-HCM-%');
DELETE FROM trade.trade_order WHERE no LIKE 'DH-DEMO-HCM-%';
DELETE FROM trade.contract_approval WHERE contract_id IN (SELECT id FROM trade.contract WHERE no LIKE 'HD-DEMO-HCM-%');
DELETE FROM trade.contract WHERE no LIKE 'HD-DEMO-HCM-%';
COMMIT;
