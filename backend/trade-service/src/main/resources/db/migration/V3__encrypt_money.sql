-- Mã hóa mức cột cho dữ liệu tiền của hợp đồng và đơn hàng (AES-256-GCM, xem vn.xnk.common.crypto). Số lượng
-- (quantity) không phải dữ liệu tiền nên giữ nguyên numeric: tồn kho và giới hạn số lượng vẫn kiểm tra được trong SQL.
-- CHECK trên cột tiền được chuyển vào ứng dụng; giá trị DEFAULT 0 của total_amount bỏ đi vì không thể là bản mã.

DO $$
DECLARE
    t record;
    r record;
BEGIN
    FOR t IN SELECT * FROM (VALUES
            ('contract',          'total_value'),
            ('contract_approval', 'threshold_snapshot'),
            ('trade_order',       'total_amount'),
            ('order_line',        'unit_price|line_total')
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

ALTER TABLE contract          ALTER COLUMN total_value TYPE varchar(256) USING total_value::text;
ALTER TABLE contract_approval ALTER COLUMN threshold_snapshot TYPE varchar(256) USING threshold_snapshot::text;
ALTER TABLE trade_order       ALTER COLUMN total_amount DROP DEFAULT;
ALTER TABLE trade_order       ALTER COLUMN total_amount TYPE varchar(256) USING total_amount::text;
ALTER TABLE order_line        ALTER COLUMN unit_price TYPE varchar(256) USING unit_price::text;
ALTER TABLE order_line        ALTER COLUMN line_total TYPE varchar(256) USING line_total::text;
