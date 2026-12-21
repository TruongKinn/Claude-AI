-- Dữ liệu mẫu cho hộp duyệt ở Tổng quan: 100 hợp đồng chờ duyệt và 100 đơn hàng chờ duyệt, để xem biểu đồ
-- phân bố theo số ngày chờ. CHỈ dùng ở môi trường dev. Chạy lại an toàn (ON CONFLICT DO NOTHING, khóa cố định).
-- Điều kiện: đã chạy SeedRunner (profile seed) nên có chi nhánh HN, HCM và đối tác DT-A, DT-B;
-- trade-service đã chạy Flyway. Không cần partner-demo.sql hay two-branch-demo.sql.
-- Cách nạp (từ thư mục gốc repo):
--   docker exec -i xnk-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < deploy/seed/approval-inbox-demo.sql
-- Xóa: chạy deploy/seed/approval-inbox-demo-clean.sql (nhận diện theo HD-DEMO-AP-* và DH-DEMO-AP-*).
--
-- Nội dung:
--   HD-DEMO-AP-0000        : hợp đồng xuất HN / DT-A đã duyệt, làm hợp đồng gốc cho các đơn bên dưới.
--   HD-DEMO-AP-0001..0100  : hợp đồng USD của HCM, trạng thái PENDING_APPROVAL, đối tác DT-A/DT-B xen kẽ, giá trị
--                            20.000 đến 199.999 USD; trên 100.000 USD thì cần Giám đốc XNK (FR-007).
--   DH-DEMO-AP-0001..0100  : đơn xuất USD của HN / DT-A, trạng thái SUBMITTED, giá trị 5.000 đến 99.999 USD.
-- Ngày ký và ngày đơn tính lùi từ CURRENT_DATE (0 đến khoảng 50 ngày, lệch về phía gần đây) nên biểu đồ luôn có
-- đủ bốn nhóm 0–7, 8–14, 15–30, 31+ ngày dù chạy vào lúc nào.
-- Lưu ý: số tiền ghi dạng bản rõ như các script seed khác; ứng dụng đọc được và backfill sẽ mã hóa sau.

\set ON_ERROR_STOP on

SELECT id AS hn_id FROM master.branch WHERE code = 'HN' \gset
SELECT id AS hcm_id FROM master.branch WHERE code = 'HCM' \gset
SELECT id AS dta_id FROM master.partner WHERE code = 'DT-A' \gset
SELECT id AS dtb_id FROM master.partner WHERE code = 'DT-B' \gset

BEGIN;

-- Bản sao danh mục trong trade (cùng mẫu với two-branch-demo.sql).
INSERT INTO trade.ref_partner (id, code, name, status) VALUES
    (:'dta_id', 'DT-A', 'Đối tác A', 'ACTIVE'),
    (:'dtb_id', 'DT-B', 'Đối tác B', 'ACTIVE')
ON CONFLICT DO NOTHING;
INSERT INTO trade.ref_branch (id, code, name, status) VALUES
    (:'hn_id', 'HN', 'Chi nhánh Hà Nội', 'ACTIVE'),
    (:'hcm_id', 'HCM', 'Chi nhánh TP. Hồ Chí Minh', 'ACTIVE')
ON CONFLICT DO NOTHING;

-- Người dùng giả lập (không phải tài khoản thật): người nộp a1, người duyệt a2.

-- ===== Hợp đồng gốc đã duyệt (cho các đơn) =====
INSERT INTO trade.contract (id, no, partner_id, branch_id, direction, incoterm, incoterm_place, currency, total_value,
                            signed_date, valid_from, valid_to, status, submitted_by, approved_by, created_by)
VALUES
 ('00000000-0000-7000-8000-000000003000', 'HD-DEMO-AP-0000', :'dta_id', :'hn_id', 'EXPORT', 'FOB', 'Cát Lái',
  'USD', '50000000', '2026-01-15', '2026-01-15', '2027-01-14', 'APPROVED',
  '00000000-0000-7000-8000-0000000000a1', '00000000-0000-7000-8000-0000000000a2', 'seed-demo')
ON CONFLICT DO NOTHING;

-- ===== 100 hợp đồng chờ duyệt (HCM) =====
-- Số ngày chờ = floor(50 * r^2) với r = ((n * 37) % 100) / 100 (hoán vị của 0..99): nhiều hợp đồng mới, ít hợp đồng cũ.
INSERT INTO trade.contract (id, no, partner_id, branch_id, direction, incoterm, incoterm_place, currency, total_value,
                            signed_date, valid_from, valid_to, status, submitted_by, approved_by, created_by)
SELECT ('00000000-0000-7000-8000-' || lpad(to_hex(12544 + n), 12, '0'))::uuid,
       'HD-DEMO-AP-' || lpad(n::text, 4, '0'),
       CASE WHEN n % 2 = 0 THEN :'dta_id'::uuid ELSE :'dtb_id'::uuid END,
       :'hcm_id'::uuid,
       CASE WHEN n % 3 = 0 THEN 'EXPORT' ELSE 'IMPORT' END,
       'CIF', 'Cát Lái', 'USD',
       (20000 + (n * 7919) % 180000)::text,
       signed.d, signed.d, signed.d + 364,
       'PENDING_APPROVAL',
       '00000000-0000-7000-8000-0000000000a1'::uuid, NULL, 'seed-demo'
FROM generate_series(1, 100) AS n,
     LATERAL (SELECT (CURRENT_DATE - floor(50 * power(((n * 37) % 100) / 100.0, 2))::int) AS d) AS signed
ON CONFLICT DO NOTHING;

-- Một lần nộp cho mỗi hợp đồng; trên ngưỡng 100.000 USD thì cần Giám đốc XNK (FR-007).
INSERT INTO trade.contract_approval (id, contract_id, submission_no, required_role, threshold_snapshot, created_by)
SELECT ('00000000-0000-7000-8000-' || lpad(to_hex(13056 + substring(c.no FROM 12)::int), 12, '0'))::uuid,
       c.id, 1,
       CASE WHEN c.total_value::numeric > 100000 THEN 'GIAM_DOC_XNK' END,
       '100000', 'seed-demo'
FROM trade.contract c
WHERE c.no LIKE 'HD-DEMO-AP-%' AND c.status = 'PENDING_APPROVAL'
ON CONFLICT DO NOTHING;

-- ===== 100 đơn hàng chờ duyệt (HN, DT-A) =====
-- Số ngày chờ = floor(45 * r^1.5) với r = ((n * 53) % 100) / 100, để hình dạng khác với hợp đồng.
INSERT INTO trade.trade_order (id, no, contract_id, partner_id, branch_id, direction, currency, order_date, total_amount,
                               status, submitted_by, approved_by, created_by)
SELECT ('00000000-0000-7000-8000-' || lpad(to_hex(12800 + n), 12, '0'))::uuid,
       'DH-DEMO-AP-' || lpad(n::text, 4, '0'),
       '00000000-0000-7000-8000-000000003000'::uuid,
       :'dta_id'::uuid, :'hn_id'::uuid, 'EXPORT', 'USD',
       CURRENT_DATE - floor(45 * power(((n * 53) % 100) / 100.0, 1.5))::int,
       (5000 + (n * 3571) % 95000)::text,
       'SUBMITTED', '00000000-0000-7000-8000-0000000000a1'::uuid, NULL, 'seed-demo'
FROM generate_series(1, 100) AS n
ON CONFLICT DO NOTHING;

COMMIT;
