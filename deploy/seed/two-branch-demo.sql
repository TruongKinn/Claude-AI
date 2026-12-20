-- Dữ liệu mẫu cho HAI chi nhánh (HN và HCM) để kiểm chứng phạm vi chi nhánh, kho, hợp đồng, đơn, lô hàng.
-- CHỈ dùng ở môi trường dev. Chạy lại an toàn (ON CONFLICT DO NOTHING, khóa cố định). Không chứa mật khẩu.
-- Điều kiện: đã chạy SeedRunner (profile seed) nên có chi nhánh HN, HCM và đối tác DT-A, DT-B;
-- các service đã chạy Flyway. Dữ liệu của partner-demo.sql (HN, DT-A) được giữ nguyên.
-- Cách nạp (từ thư mục gốc repo):
--   docker exec -i xnk-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < deploy/seed/two-branch-demo.sql
-- Xóa: chạy deploy/seed/two-branch-demo-clean.sql (nhận diện theo *-DEMO-HCM-* và kho HN-KHO-01 / HCM-KHO-01).
--
-- Nội dung theo chi nhánh:
--   HN : kho HN-KHO-01, 5.000 SK1 nhập kho qua lô LH-DEMO-0001 (đã đóng), 3.000 SK1 xuất cho DH-DEMO-0002.
--   HCM: kho HCM-KHO-01, hợp đồng xuất DT-B (JPY, đã duyệt), đơn DH-DEMO-HCM-0001 (hoàn tất),
--        đơn DH-DEMO-HCM-0002 (đang thực hiện), hợp đồng nhập DT-A 180.000 USD chờ Giám đốc duyệt (vượt ngưỡng),
--        lô hàng đường biển đã giao và lô hàng hàng không đang vận chuyển, hai chứng từ, tồn kho.
-- Lưu ý: không có tệp chứng từ thật trong MinIO cho dữ liệu HCM (chứng từ chỉ có bản ghi metadata).

\set ON_ERROR_STOP on

SELECT id AS hn_id FROM master.branch WHERE code = 'HN' \gset
SELECT id AS hcm_id FROM master.branch WHERE code = 'HCM' \gset
SELECT id AS dta_id FROM master.partner WHERE code = 'DT-A' \gset
SELECT id AS dtb_id FROM master.partner WHERE code = 'DT-B' \gset
SELECT id AS sk1_id FROM master.product WHERE sku = 'SK1' \gset

BEGIN;

-- Người dùng giả lập (không phải tài khoản thật): người nộp a1, người duyệt a2, người tạo a3.
-- Dùng cùng mẫu với partner-demo.sql.

-- ===== Danh mục: đối tác và chi nhánh trong bản sao của trade và logistics =====
INSERT INTO trade.ref_partner (id, code, name, status) VALUES
    (:'dtb_id', 'DT-B', 'Đối tác B', 'ACTIVE'),
    (:'dta_id', 'DT-A', 'Đối tác A', 'ACTIVE')
ON CONFLICT DO NOTHING;
INSERT INTO trade.ref_branch (id, code, name, status) VALUES
    (:'hn_id', 'HN', 'Chi nhánh Hà Nội', 'ACTIVE'),
    (:'hcm_id', 'HCM', 'Chi nhánh TP. Hồ Chí Minh', 'ACTIVE')
ON CONFLICT DO NOTHING;
INSERT INTO logistics.ref_partner (id, code, name) VALUES
    (:'dtb_id', 'DT-B', 'Đối tác B'),
    (:'dta_id', 'DT-A', 'Đối tác A')
ON CONFLICT DO NOTHING;
INSERT INTO logistics.ref_branch (id, code, name) VALUES
    (:'hn_id', 'HN', 'Chi nhánh Hà Nội'),
    (:'hcm_id', 'HCM', 'Chi nhánh TP. Hồ Chí Minh')
ON CONFLICT DO NOTHING;

-- ===== Sản phẩm (master và bản sao trade, logistics) =====
INSERT INTO master.product (id, sku, name, unit, hs_code) VALUES
    ('00000000-0000-7000-8000-000000002f01', 'HCM-AO-THUN', 'Áo thun cotton', 'CAI', '6109.10'),
    ('00000000-0000-7000-8000-000000002f02', 'HCM-CA-PHE', 'Cà phê nhân', 'KG', '0901.21'),
    ('00000000-0000-7000-8000-000000002f03', 'HCM-LAPTOP', 'Máy tính xách tay', 'CAI', '8471.30')
ON CONFLICT DO NOTHING;
INSERT INTO trade.ref_product (id, sku, name, unit, hs_code, status) VALUES
    ('00000000-0000-7000-8000-000000002f01', 'HCM-AO-THUN', 'Áo thun cotton', 'CAI', '6109.10', 'ACTIVE'),
    ('00000000-0000-7000-8000-000000002f02', 'HCM-CA-PHE', 'Cà phê nhân', 'KG', '0901.21', 'ACTIVE'),
    ('00000000-0000-7000-8000-000000002f03', 'HCM-LAPTOP', 'Máy tính xách tay', 'CAI', '8471.30', 'ACTIVE'),
    (:'sk1_id', 'SK1', 'SK1', NULL, '0303.89', 'ACTIVE')
ON CONFLICT DO NOTHING;
INSERT INTO logistics.ref_product (id, sku, name, hs_code, status) VALUES
    ('00000000-0000-7000-8000-000000002f01', 'HCM-AO-THUN', 'Áo thun cotton', '6109.10', 'ACTIVE'),
    ('00000000-0000-7000-8000-000000002f02', 'HCM-CA-PHE', 'Cà phê nhân', '0901.21', 'ACTIVE'),
    ('00000000-0000-7000-8000-000000002f03', 'HCM-LAPTOP', 'Máy tính xách tay', '8471.30', 'ACTIVE'),
    (:'sk1_id', 'SK1', 'SK1', '0303.89', 'ACTIVE')
ON CONFLICT DO NOTHING;

-- ===== Hợp đồng: HCM xuất cho DT-B (JPY, đã duyệt), HCM nhập từ DT-A (USD, chờ duyệt vượt ngưỡng) =====
INSERT INTO trade.contract (id, no, partner_id, branch_id, direction, incoterm, incoterm_place, currency, total_value,
                            signed_date, valid_from, valid_to, status, submitted_by, approved_by, created_by)
VALUES
 ('00000000-0000-7000-8000-000000002101', 'HD-DEMO-HCM-0001', :'dtb_id', :'hcm_id', 'EXPORT', 'FOB', 'Cát Lái',
  'JPY', 3500000, '2026-08-15', '2026-08-15', '2027-08-14', 'APPROVED',
  '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo'),
 ('00000000-0000-7000-8000-000000002102', 'HD-DEMO-HCM-0002', :'dta_id', :'hcm_id', 'IMPORT', 'CIF', 'Cát Lái',
  'USD', 180000, '2026-12-01', '2026-12-01', '2027-11-30', 'PENDING_APPROVAL',
  '00000000-0000-7000-8000-0000000000a1', NULL, 'seed-demo')
ON CONFLICT DO NOTHING;

-- Hợp đồng 180.000 USD vượt ngưỡng 100.000 USD: một lần nộp, cần Giám đốc XNK (FR-007).
INSERT INTO trade.contract_approval (id, contract_id, submission_no, required_role, threshold_snapshot, created_by)
VALUES ('00000000-0000-7000-8000-000000002901', '00000000-0000-7000-8000-000000002102', 1, 'GIAM_DOC_XNK', 100000, 'seed-demo')
ON CONFLICT DO NOTHING;

-- ===== Đơn hàng HCM =====
INSERT INTO trade.trade_order (id, no, contract_id, partner_id, branch_id, direction, currency, order_date, total_amount,
                               status, submitted_by, approved_by, created_by)
VALUES
 ('00000000-0000-7000-8000-000000002201', 'DH-DEMO-HCM-0001', '00000000-0000-7000-8000-000000002101', :'dtb_id', :'hcm_id',
  'EXPORT', 'JPY', '2026-08-20', 1200000, 'COMPLETED',
  '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo'),
 ('00000000-0000-7000-8000-000000002202', 'DH-DEMO-HCM-0002', '00000000-0000-7000-8000-000000002101', :'dtb_id', :'hcm_id',
  'EXPORT', 'JPY', '2026-11-05', 800000, 'IN_FULFILLMENT',
  '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo')
ON CONFLICT DO NOTHING;

INSERT INTO trade.order_line (id, order_id, line_no, product_id, product_sku, hs_code, unit, quantity, unit_price, line_total, created_by)
VALUES
 ('00000000-0000-7000-8000-000000002301', '00000000-0000-7000-8000-000000002201', 1, '00000000-0000-7000-8000-000000002f01', 'HCM-AO-THUN', '6109.10', 'CAI', 2000, 600, 1200000, 'seed-demo'),
 ('00000000-0000-7000-8000-000000002302', '00000000-0000-7000-8000-000000002202', 1, '00000000-0000-7000-8000-000000002f02', 'HCM-CA-PHE', '0901.21', 'KG', 1000, 800, 800000, 'seed-demo')
ON CONFLICT DO NOTHING;

INSERT INTO logistics.ref_order (id, no, partner_id, branch_id, currency, direction, status) VALUES
 ('00000000-0000-7000-8000-000000002201', 'DH-DEMO-HCM-0001', :'dtb_id', :'hcm_id', 'JPY', 'EXPORT', 'APPROVED'),
 ('00000000-0000-7000-8000-000000002202', 'DH-DEMO-HCM-0002', :'dtb_id', :'hcm_id', 'JPY', 'EXPORT', 'APPROVED')
ON CONFLICT DO NOTHING;

-- ===== Lô hàng HCM: một lô đường biển đã giao, một lô hàng không đang vận chuyển =====
INSERT INTO logistics.shipment (id, no, order_id, branch_id, partner_id, mode, carrier, bl_no, awb_no, etd, eta, atd, ata,
                                status, created_by, updated_by)
VALUES
 ('00000000-0000-7000-8000-000000002401', 'LH-DEMO-HCM-0001', '00000000-0000-7000-8000-000000002201', :'hcm_id', :'dtb_id',
  'SEA', 'Evergreen', 'EGLV-DEMO-HCM-0001', NULL, '2026-09-10', '2026-09-28', '2026-09-11', '2026-09-29',
  'DELIVERED', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-000000002402', 'LH-DEMO-HCM-0002', '00000000-0000-7000-8000-000000002202', :'hcm_id', :'dtb_id',
  'AIR', 'Vietnam Airlines Cargo', NULL, 'AWB-DEMO-HCM-0002', '2026-12-18', '2026-12-21', '2026-12-18', NULL,
  'IN_TRANSIT', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

INSERT INTO logistics.container (id, shipment_id, container_no, type, seal_no) VALUES
 ('00000000-0000-7000-8000-000000002501', '00000000-0000-7000-8000-000000002401', 'MSKU-DEMO-0001', '40HC', 'SEAL-DEMO-001')
ON CONFLICT DO NOTHING;

-- ===== Chứng từ HCM (chỉ metadata, không có tệp trong MinIO) =====
INSERT INTO logistics.document (id, no, type, order_id, shipment_id, partner_id, branch_id, status, note, created_by,
                                submitted_by, approved_by, updated_by)
VALUES
 ('00000000-0000-7000-8000-000000002601', 'CT-DEMO-HCM-0001', 'COMMERCIAL_INVOICE', '00000000-0000-7000-8000-000000002201',
  '00000000-0000-7000-8000-000000002401', :'dtb_id', :'hcm_id', 'APPROVED', 'Hóa đơn thương mại đơn HCM-0001',
  '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2',
  '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-000000002602', 'CT-DEMO-HCM-0002', 'PACKING_LIST', '00000000-0000-7000-8000-000000002202',
  '00000000-0000-7000-8000-000000002402', :'dtb_id', :'hcm_id', 'DRAFT', 'Phiếu đóng gói đang soạn',
  '00000000-0000-7000-8000-0000000000a3', NULL, NULL, '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

-- ===== Kho và tồn kho: mỗi chi nhánh một kho =====
INSERT INTO logistics.warehouse (id, branch_id, code, name, status, created_by, updated_by) VALUES
 ('00000000-0000-7000-8000-000000002701', :'hn_id', 'HN-KHO-01', 'Kho Hà Nội 1', 'ACTIVE',
  '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-000000002702', :'hcm_id', 'HCM-KHO-01', 'Kho TP.HCM 1', 'ACTIVE',
  '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

-- Biến động chỉ thêm (chặn UPDATE/DELETE bằng trigger). IN phải có shipment_id.
INSERT INTO logistics.stock_movement (id, warehouse_id, branch_id, product_id, shipment_id, type, quantity, reference, occurred_at, created_by)
VALUES
 ('00000000-0000-7000-8000-000000002801', '00000000-0000-7000-8000-000000002701', :'hn_id', :'sk1_id',
  '00000000-0000-7000-8000-00000000b001', 'IN', 5000, 'Nhập theo LH-DEMO-0001', '2026-10-13 09:00+07', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-000000002802', '00000000-0000-7000-8000-000000002701', :'hn_id', :'sk1_id',
  NULL, 'OUT', 3000, 'Xuất cho DH-DEMO-0002', '2026-11-01 10:00+07', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-000000002803', '00000000-0000-7000-8000-000000002702', :'hcm_id', '00000000-0000-7000-8000-000000002f01',
  '00000000-0000-7000-8000-000000002401', 'IN', 2000, 'Nhập theo LH-DEMO-HCM-0001', '2026-09-30 08:30+07', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-000000002804', '00000000-0000-7000-8000-000000002702', :'hcm_id', '00000000-0000-7000-8000-000000002f02',
  '00000000-0000-7000-8000-000000002402', 'IN', 1000, 'Nhập theo LH-DEMO-HCM-0002', '2026-12-18 07:00+07', '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

-- Tồn kho = tổng biến động (cập nhật trực tiếp khi nạp dữ liệu mẫu).
INSERT INTO logistics.stock_balance (warehouse_id, product_id, branch_id, quantity) VALUES
 ('00000000-0000-7000-8000-000000002701', :'sk1_id', :'hn_id', 2000),
 ('00000000-0000-7000-8000-000000002702', '00000000-0000-7000-8000-000000002f01', :'hcm_id', 2000),
 ('00000000-0000-7000-8000-000000002702', '00000000-0000-7000-8000-000000002f02', :'hcm_id', 1000)
ON CONFLICT DO NOTHING;

COMMIT;
