-- Danh mục nền: chi nhánh, đối tác, đồng tiền, mã HS, sản phẩm (data-model.md mục 1).
-- Cột tax_no_enc và bank_account_enc được mã hóa ở tầng ứng dụng (ColumnEncryptor, FR-032).

CREATE TABLE branch (
    id         uuid         PRIMARY KEY,
    code       varchar(20)  NOT NULL UNIQUE,
    name       varchar(200) NOT NULL,
    timezone   varchar(50)  NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    status     varchar(10)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at timestamptz  NOT NULL DEFAULT now(),
    created_by varchar(100) NOT NULL DEFAULT 'system',
    updated_at timestamptz  NOT NULL DEFAULT now(),
    updated_by varchar(100) NOT NULL DEFAULT 'system',
    version    bigint       NOT NULL DEFAULT 0
);

-- Đồng tiền là dữ liệu tham chiếu theo ISO 4217; không có API ghi nên nạp ở migration.
CREATE TABLE currency (
    code  char(3)      PRIMARY KEY,
    name  varchar(100) NOT NULL,
    scale smallint     NOT NULL CHECK (scale BETWEEN 0 AND 4)
);

CREATE TABLE partner (
    id               uuid         PRIMARY KEY,
    code             varchar(30)  NOT NULL UNIQUE,
    name             varchar(200) NOT NULL,
    country          char(2)      NOT NULL,
    type             varchar(10)  NOT NULL CHECK (type IN ('SUPPLIER', 'CUSTOMER', 'BOTH')),
    address          varchar(300),
    default_currency char(3)      REFERENCES currency (code),
    tax_no_enc       text,
    bank_account_enc text,
    status           varchar(12)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'ANONYMIZED')),
    anonymized_at    timestamptz,
    created_at       timestamptz  NOT NULL DEFAULT now(),
    created_by       varchar(100) NOT NULL DEFAULT 'system',
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    updated_by       varchar(100) NOT NULL DEFAULT 'system',
    version          bigint       NOT NULL DEFAULT 0
);

CREATE TABLE partner_contact (
    id         uuid         PRIMARY KEY,
    partner_id uuid         NOT NULL REFERENCES partner (id),
    name       varchar(200) NOT NULL,
    email      varchar(254),
    phone      varchar(50),
    created_at timestamptz  NOT NULL DEFAULT now(),
    created_by varchar(100) NOT NULL DEFAULT 'system',
    updated_at timestamptz  NOT NULL DEFAULT now(),
    updated_by varchar(100) NOT NULL DEFAULT 'system',
    version    bigint       NOT NULL DEFAULT 0
);
CREATE INDEX ix_partner_contact_partner ON partner_contact (partner_id);

CREATE TABLE hs_code (
    id          uuid          PRIMARY KEY,
    code        varchar(20)   NOT NULL UNIQUE,
    description varchar(500)  NOT NULL,
    created_at  timestamptz   NOT NULL DEFAULT now(),
    created_by  varchar(100)  NOT NULL DEFAULT 'system',
    updated_at  timestamptz   NOT NULL DEFAULT now(),
    updated_by  varchar(100)  NOT NULL DEFAULT 'system',
    version     bigint        NOT NULL DEFAULT 0
);

CREATE TABLE product (
    id         uuid         PRIMARY KEY,
    sku        varchar(50)  NOT NULL UNIQUE,
    name       varchar(200) NOT NULL,
    unit       varchar(20)  NOT NULL,
    hs_code    varchar(20)  NOT NULL REFERENCES hs_code (code),
    status     varchar(10)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at timestamptz  NOT NULL DEFAULT now(),
    created_by varchar(100) NOT NULL DEFAULT 'system',
    updated_at timestamptz  NOT NULL DEFAULT now(),
    updated_by varchar(100) NOT NULL DEFAULT 'system',
    version    bigint       NOT NULL DEFAULT 0
);

ALTER TABLE user_account
    ADD CONSTRAINT fk_user_account_partner FOREIGN KEY (partner_id) REFERENCES partner (id);

INSERT INTO currency (code, name, scale) VALUES
    ('VND', 'Đồng Việt Nam', 0),
    ('USD', 'Đô la Mỹ', 2),
    ('EUR', 'Euro', 2),
    ('JPY', 'Yên Nhật', 0)
ON CONFLICT (code) DO NOTHING;
