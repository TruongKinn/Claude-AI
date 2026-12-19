-- Dữ liệu mẫu cho màn hình "Bộ chứng từ" của lô hàng (fe-noibo). CHỈ dùng ở môi trường dev.
-- Chạy sau partner-demo.sql (cần lô LH-DEMO-0001 và LH-DEMO-0002). Chạy lại an toàn (ON CONFLICT DO NOTHING).
-- Cách nạp (từ thư mục gốc repo):
--   docker exec -i xnk-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < deploy/seed/check-demo.sql
-- Kết quả kỳ vọng:
--   LH-DEMO-0001 (ĐÃ ĐÓNG, đường biển): đủ chứng từ bắt buộc, chỉ cảnh báo thiếu C/O -> "Đủ chứng từ".
--   LH-DEMO-0002 (ĐANG VẬN CHUYỂN): thiếu hóa đơn thương mại (chặn), phiếu đóng gói còn nháp (chặn).
-- Xóa: chạy câu DELETE ở cuối file (đánh dấu cố định CT-CHECK-%).

\set ON_ERROR_STOP on

SELECT id AS pid FROM master.partner WHERE code = 'DT-A' \gset
SELECT id AS bid FROM master.branch WHERE code = 'HN' \gset

INSERT INTO logistics.document (id, no, type, order_id, shipment_id, partner_id, branch_id, status, note, created_by, submitted_by, approved_by, updated_by)
VALUES
 ('00000000-0000-7000-8000-00000000c001', 'CT-CHECK-0001', 'BILL_OF_LADING', '00000000-0000-7000-8000-00000000d001', '00000000-0000-7000-8000-00000000b001', :'pid', :'bid', 'APPROVED', 'Vận đơn (dữ liệu kiểm tra bộ chứng từ)', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000c002', 'CT-CHECK-0002', 'CUSTOMS_DECLARATION', '00000000-0000-7000-8000-00000000d001', '00000000-0000-7000-8000-00000000b001', :'pid', :'bid', 'APPROVED', 'Tờ khai hải quan (dữ liệu kiểm tra)', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a3', '00000000-0000-7000-8000-0000000000a2', '00000000-0000-7000-8000-0000000000a3'),
 ('00000000-0000-7000-8000-00000000c003', 'CT-CHECK-0003', 'PACKING_LIST', '00000000-0000-7000-8000-00000000d002', '00000000-0000-7000-8000-00000000b002', :'pid', :'bid', 'DRAFT', 'Phiếu đóng gói đang soạn (dữ liệu kiểm tra)', '00000000-0000-7000-8000-0000000000a3', NULL, NULL, '00000000-0000-7000-8000-0000000000a3')
ON CONFLICT DO NOTHING;

-- Xóa dữ liệu kiểm tra bộ chứng từ (không ảnh hưởng dữ liệu partner-demo)
-- DELETE FROM logistics.document WHERE no LIKE 'CT-CHECK-%';
