-- Dữ liệu mẫu cho cổng đối tác (đối tác DT-A, tài khoản a.partner). CHỈ dùng ở môi trường dev.
-- Chạy lại an toàn (idempotent, khóa cố định). Không chứa mật khẩu hay khóa nào.
-- Điều kiện: đã chạy SeedRunner (profile seed) nên có đối tác DT-A và chi nhánh HN; các service đã chạy Flyway.
-- Cách nạp (từ thư mục gốc repo):
--   docker exec -i xnk-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < deploy/seed/partner-demo.sql
-- Xóa dữ liệu mẫu: chạy deploy/seed/partner-demo-clean.sql.
-- Ghi chú: đối tác chỉ có quyền order:read, document:read, document:download nên chỉ thấy đơn hàng và chứng từ.
-- Hợp đồng, lô hàng chỉ để nhân viên nội bộ thấy. Tệp chứng từ trỏ tới object_key mẫu, chưa có đối tượng thật trong MinIO.

\set ON_ERROR_STOP on

SELECT id AS pid FROM master.partner WHERE code = 'DT-A' \gset
SELECT id AS bid FROM master.branch WHERE code = 'HN' \gset

BEGIN;

INSERT INTO trade.ref_partner (id, code, name, status) VALUES (:'pid', 'DT-A', 'Đối tác A', 'ACTIVE') ON CONFLICT DO NOTHING;
INSERT INTO trade.ref_branch (id, code, name, status) VALUES (:'bid', 'HN', 'Chi nhánh Hà Nội', 'ACTIVE') ON CONFLICT DO NOTHING;

-- Hợp đồng
INSERT INTO trade.contract (id, no, partner_id, branch_id, direction, incoterm, incoterm_place, currency, total_value,
                            signed_date, valid_from, valid_to, status, submitted_by, approved_by, created_by)
VALUES
 ('00000000-0000-7000-8000-00000000c001', 'HD-DEMO-0001', :'pid', :'bid', 'IMPORT', 'CIF', 'Hải Phòng', 'USD', 250000,
  '2026-09-01', '2026-09-01', '2027-08-31', 'APPROVED', '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo'),
 ('00000000-0000-7000-8000-00000000c002', 'HD-DEMO-0002', :'pid', :'bid', 'EXPORT', 'FOB', 'Cát Lái', 'USD', 120000,
  '2026-10-10', '2026-10-10', '2027-10-09', 'APPROVED', '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo')
ON CONFLICT DO NOTHING;

-- Đơn hàng
INSERT INTO trade.trade_order (id, no, contract_id, partner_id, branch_id, direction, currency, order_date, total_amount,
                               status, submitted_by, approved_by, created_by)
VALUES
 ('00000000-0000-7000-8000-00000000d001', 'DH-DEMO-0001', '00000000-0000-7000-8000-00000000c001', :'pid', :'bid', 'IMPORT', 'USD', '2026-09-15', 48000, 'COMPLETED', '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo'),
 ('00000000-0000-7000-8000-00000000d002', 'DH-DEMO-0002', '00000000-0000-7000-8000-00000000c001', :'pid', :'bid', 'IMPORT', 'USD', '2026-10-20', 36500, 'IN_FULFILLMENT', '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo'),
 ('00000000-0000-7000-8000-00000000d003', 'DH-DEMO-0003', '00000000-0000-7000-8000-00000000c002', :'pid', :'bid', 'EXPORT', 'USD', '2026-11-12', 27200, 'APPROVED', '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo'),
 ('00000000-0000-7000-8000-00000000d004', 'DH-DEMO-0004', '00000000-0000-7000-8000-00000000c002', :'pid', :'bid', 'EXPORT', 'USD', '2026-12-05', 18900, 'SUBMITTED', '00000000-0000-7000-8000-0000000000a1', NULL, 'seed-demo'),
 ('00000000-0000-7000-8000-00000000d005', 'DH-DEMO-0005', '00000000-0000-7000-8000-00000000c001', :'pid', :'bid', 'IMPORT', 'USD', '2026-11-28', 9800, 'REJECTED', '00000000-0000-7000-8000-0000000000a1', NULL, 'seed-demo')
ON CONFLICT DO NOTHING;

INSERT INTO trade.order_line (id, order_id, line_no, product_id, product_sku, hs_code, unit, quantity, unit_price, line_total, created_by)
VALUES
 ('00000000-0000-7000-8000-00000000e101', '00000000-0000-7000-8000-00000000d001', 1, '00000000-0000-7000-8000-00000000f001', 'VAI-COTTON-01', '5208.12', 'MET', 8000, 4.5, 36000, 'seed-demo'),
 ('00000000-0000-7000-8000-00000000e102', '00000000-0000-7000-8000-00000000d001', 2, '00000000-0000-7000-8000-00000000f002', 'CHI-MAY-02', '5401.10', 'CUON', 2000, 6, 12000, 'seed-demo'),
 ('00000000-0000-7000-8000-00000000e201', '00000000-0000-7000-8000-00000000d002', 1, '00000000-0000-7000-8000-00000000f001', 'VAI-COTTON-01', '5208.12', 'MET', 5000, 4.5, 22500, 'seed-demo'),
 ('00000000-0000-7000-8000-00000000e202', '00000000-0000-7000-8000-00000000d002', 2, '00000000-0000-7000-8000-00000000f003', 'KHOA-KEO-03', '9607.11', 'CAI', 14000, 1, 14000, 'seed-demo'),
 ('00000000-0000-7000-8000-00000000e301', '00000000-0000-7000-8000-00000000d003', 1, '00000000-0000-7000-8000-00000000f004', 'CA-PHE-04', '0901.11', 'KG', 8000, 3.4, 27200, 'seed-demo'),
 ('00000000-0000-7000-8000-00000000e401', '00000000-0000-7000-8000-00000000d004', 1, '00000000-0000-7000-8000-00000000f004', 'CA-PHE-04', '0901.11', 'KG', 5000, 3.78, 18900, 'seed-demo'),
 ('00000000-0000-7000-8000-00000000e501', '00000000-0000-7000-8000-00000000d005', 1, '00000000-0000-7000-8000-00000000f003', 'KHOA-KEO-03', '9607.11', 'CAI', 9800, 1, 9800, 'seed-demo')
ON CONFLICT DO NOTHING;
UPDATE trade.trade_order SET reject_reason = 'Đơn giá vượt mức thỏa thuận trong hợp đồng' WHERE id = '00000000-0000-7000-8000-00000000d005' AND reject_reason IS NULL;

-- Bản sao tham chiếu đơn trong logistics
INSERT INTO logistics.ref_order (id, no, partner_id, branch_id, currency, direction, status) VALUES
 ('00000000-0000-7000-8000-00000000d001', 'DH-DEMO-0001', :'pid', :'bid', 'USD', 'IMPORT', 'APPROVED'),
 ('00000000-0000-7000-8000-00000000d002', 'DH-DEMO-0002', :'pid', :'bid', 'USD', 'IMPORT', 'APPROVED'),
 ('00000000-0000-7000-8000-00000000d003', 'DH-DEMO-0003', :'pid', :'bid', 'USD', 'EXPORT', 'APPROVED')
ON CONFLICT DO NOTHING;
INSERT INTO logistics.ref_partner (id, code, name) VALUES (:'pid', 'DT-A', 'Đối tác A') ON CONFLICT DO NOTHING;
INSERT INTO logistics.ref_branch (id, code, name) VALUES (:'bid', 'HN', 'Chi nhánh Hà Nội') ON CONFLICT DO NOTHING;

-- Lô hàng
INSERT INTO logistics.shipment (id, no, order_id, branch_id, partner_id, mode, carrier, bl_no, etd, eta, atd, ata, status, created_by, updated_by)
VALUES
 ('00000000-0000-7000-8000-00000000b001', 'LH-DEMO-0001', '00000000-0000-7000-8000-00000000d001', :'bid', :'pid', 'SEA', 'Evergreen', 'EGLV-DEMO-0001', '2026-09-25', '2026-10-12', '2026-09-26', '2026-10-13', 'DELIVERED', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000b002', 'LH-DEMO-0002', '00000000-0000-7000-8000-00000000d002', :'bid', :'pid', 'SEA', 'Maersk', 'MAEU-DEMO-0002', '2026-12-10', '2027-01-02', '2026-12-11', NULL, 'IN_TRANSIT', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

-- Chứng từ (created_by khác approved_by theo ràng buộc người duyệt)
INSERT INTO logistics.document (id, no, type, order_id, shipment_id, partner_id, branch_id, status, note, created_by, submitted_by, approved_by, updated_by)
VALUES
 ('00000000-0000-7000-8000-00000000a001', 'CT-DEMO-0001', 'COMMERCIAL_INVOICE', '00000000-0000-7000-8000-00000000d001', '00000000-0000-7000-8000-00000000b001', :'pid', :'bid', 'APPROVED', 'Hóa đơn thương mại', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000a002', 'CT-DEMO-0002', 'PACKING_LIST', '00000000-0000-7000-8000-00000000d001', '00000000-0000-7000-8000-00000000b001', :'pid', :'bid', 'APPROVED', 'Phiếu đóng gói', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000a003', 'CT-DEMO-0003', 'BILL_OF_LADING', '00000000-0000-7000-8000-00000000d002', '00000000-0000-7000-8000-00000000b002', :'pid', :'bid', 'APPROVED', 'Vận đơn đường biển', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000a004', 'CT-DEMO-0004', 'CERTIFICATE_OF_ORIGIN', '00000000-0000-7000-8000-00000000d002', NULL, :'pid', :'bid', 'SUBMITTED', 'Giấy chứng nhận xuất xứ', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', NULL, '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000a005', 'CT-DEMO-0005', 'COMMERCIAL_INVOICE', '00000000-0000-7000-8000-00000000d003', NULL, :'pid', :'bid', 'SUBMITTED', 'Hóa đơn thương mại đơn xuất', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', NULL, '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

INSERT INTO logistics.document_file (id, document_id, version, file_name, object_key, sha256, size_bytes, content_type, scan_status, uploaded_by)
VALUES
 ('00000000-0000-7000-8000-00000000aa01', '00000000-0000-7000-8000-00000000a001', 1, 'invoice-DH-DEMO-0001.pdf', 'demo/CT-DEMO-0001/v1/invoice.pdf', repeat('a1', 32), 182400, 'application/pdf', 'CLEAN', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000aa02', '00000000-0000-7000-8000-00000000a002', 1, 'packing-list-DH-DEMO-0001.pdf', 'demo/CT-DEMO-0002/v1/packing.pdf', repeat('a2', 32), 95300, 'application/pdf', 'CLEAN', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000aa03', '00000000-0000-7000-8000-00000000a003', 1, 'bill-of-lading-MAEU-0002.pdf', 'demo/CT-DEMO-0003/v1/bl.pdf', repeat('a3', 32), 240100, 'application/pdf', 'CLEAN', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000aa04', '00000000-0000-7000-8000-00000000a004', 1, 'co-form-e.pdf', 'demo/CT-DEMO-0004/v1/co.pdf', repeat('a4', 32), 120800, 'application/pdf', 'PENDING', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000aa05', '00000000-0000-7000-8000-00000000a005', 1, 'invoice-DH-DEMO-0003.pdf', 'demo/CT-DEMO-0005/v1/invoice.pdf', repeat('a5', 32), 150000, 'application/pdf', 'CLEAN', '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

COMMIT;
