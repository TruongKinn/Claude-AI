-- Mã hóa mức cột cho dữ liệu tiền (AES-256-GCM, xem vn.xnk.common.crypto). Cột numeric chuyển sang varchar lưu chuỗi
-- 'enc:v1:<phiên bản khóa>:<base64>'.
--
-- 1) Bỏ CHECK trên cột tiền: không kiểm tra được trên bản mã. Các ràng buộc (dương, tỷ lệ 0..1, outstanding <= original)
--    được kiểm tra trong ứng dụng trước khi ghi.
-- 2) Đổi kiểu. Giá trị cũ (bản rõ) vẫn đọc được; backfill khi khởi động sẽ mã hóa chúng.
-- 3) Không có chỉ mục nào trên các cột này (đã kiểm tra), nên không mất chỉ mục.

DO $$
DECLARE
    t record;
    r record;
BEGIN
    FOR t IN SELECT * FROM (VALUES
            ('exchange_rate',      'rate_to_base'),
            ('ref_tax_rate',       'rate'),
            ('account_item',       'original_amount|outstanding_amount|base_amount'),
            ('payment',            'amount'),
            ('payment_allocation', 'amount|base_amount'),
            ('revaluation_entry',  'diff_base_amount'),
            ('tax_calculation',    'basis_amount|tax_amount|base_tax_amount')
        ) AS v(tbl, cols)
    LOOP
        FOR r IN SELECT c.conname FROM pg_constraint c
                 WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c'
                   AND pg_get_constraintdef(c.oid) ~ ('\m(' || t.cols || ')\M')
        LOOP
            EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, r.conname);
        END LOOP;
    END LOOP;
END $$;

ALTER TABLE exchange_rate ALTER COLUMN rate_to_base TYPE varchar(256) USING rate_to_base::text;

ALTER TABLE ref_tax_rate ALTER COLUMN rate TYPE varchar(256) USING rate::text;

ALTER TABLE account_item
    ALTER COLUMN original_amount    TYPE varchar(256) USING original_amount::text,
    ALTER COLUMN outstanding_amount TYPE varchar(256) USING outstanding_amount::text,
    ALTER COLUMN base_amount        TYPE varchar(256) USING base_amount::text;

ALTER TABLE payment ALTER COLUMN amount TYPE varchar(256) USING amount::text;

ALTER TABLE payment_allocation
    ALTER COLUMN amount      TYPE varchar(256) USING amount::text,
    ALTER COLUMN base_amount TYPE varchar(256) USING base_amount::text;

ALTER TABLE revaluation_entry ALTER COLUMN diff_base_amount TYPE varchar(256) USING diff_base_amount::text;

ALTER TABLE tax_calculation
    ALTER COLUMN basis_amount    TYPE varchar(256) USING basis_amount::text,
    ALTER COLUMN tax_amount      TYPE varchar(256) USING tax_amount::text,
    ALTER COLUMN base_tax_amount TYPE varchar(256) USING base_tax_amount::text;
