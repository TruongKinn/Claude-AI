-- Biểu thuế theo mã HS và ngày hiệu lực (data-model.md tax_rate; R14; FR-021).
-- Ràng buộc loại trừ trên khoảng ngày: hai khoảng cùng (hs_code, tax_type) không được chồng lấn.
-- effective_to rỗng nghĩa là còn hiệu lực. Hai đầu khoảng đều bao gồm.

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE tax_rate (
    id             uuid          PRIMARY KEY,
    hs_code        varchar(20)   NOT NULL REFERENCES hs_code (code),
    tax_type       varchar(20)   NOT NULL CHECK (tax_type IN ('IMPORT_DUTY', 'VAT')),
    rate           numeric(9,6)  NOT NULL CHECK (rate >= 0 AND rate <= 1),
    effective_from date          NOT NULL,
    effective_to   date,
    created_at     timestamptz   NOT NULL DEFAULT now(),
    created_by     varchar(100)  NOT NULL DEFAULT 'system',
    updated_at     timestamptz   NOT NULL DEFAULT now(),
    updated_by     varchar(100)  NOT NULL DEFAULT 'system',
    version        bigint        NOT NULL DEFAULT 0,
    CONSTRAINT ck_tax_rate_range CHECK (effective_to IS NULL OR effective_to >= effective_from),
    CONSTRAINT ex_tax_rate_no_overlap EXCLUDE USING gist (
        hs_code WITH =,
        tax_type WITH =,
        daterange(effective_from, effective_to, '[]') WITH &&
    )
);

CREATE INDEX ix_tax_rate_lookup ON tax_rate (hs_code, tax_type, effective_from);
