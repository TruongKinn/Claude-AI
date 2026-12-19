-- Mã hóa mức cột cho dữ liệu tiền và thuế suất (AES-256-GCM, xem vn.xnk.common.crypto). Cột numeric chuyển sang varchar
-- lưu chuỗi 'enc:v1:<phiên bản khóa>:<base64>'. CHECK trên cột này được chuyển vào ứng dụng; giá trị cũ được backfill
-- khi khởi động.

DO $$
DECLARE
    t record;
    r record;
BEGIN
    FOR t IN SELECT * FROM (VALUES
            ('user_limit',         'max_contract_value'),
            ('tax_rate',           'rate'),
            ('approval_threshold', 'amount')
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

ALTER TABLE user_limit         ALTER COLUMN max_contract_value TYPE varchar(256) USING max_contract_value::text;
ALTER TABLE tax_rate           ALTER COLUMN rate TYPE varchar(256) USING rate::text;
ALTER TABLE approval_threshold ALTER COLUMN amount TYPE varchar(256) USING amount::text;
