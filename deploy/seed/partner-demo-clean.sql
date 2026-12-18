-- Xóa dữ liệu mẫu cổng đối tác do partner-demo.sql tạo (nhận diện theo số chứng từ/đơn/hợp đồng *-DEMO-*).
\set ON_ERROR_STOP on
BEGIN;
DELETE FROM logistics.document_file WHERE document_id IN (SELECT id FROM logistics.document WHERE no LIKE 'CT-DEMO-%');
DELETE FROM logistics.document WHERE no LIKE 'CT-DEMO-%';
DELETE FROM logistics.shipment WHERE no LIKE 'LH-DEMO-%';
DELETE FROM logistics.ref_order WHERE no LIKE 'DH-DEMO-%';
DELETE FROM trade.order_line WHERE order_id IN (SELECT id FROM trade.trade_order WHERE no LIKE 'DH-DEMO-%');
DELETE FROM trade.trade_order WHERE no LIKE 'DH-DEMO-%';
DELETE FROM trade.contract WHERE no LIKE 'HD-DEMO-%';
COMMIT;
