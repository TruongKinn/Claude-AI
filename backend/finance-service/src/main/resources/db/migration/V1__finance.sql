-- V1: tài chính (data-model.md mục 4; R12, R13, R14, R21). Schema finance được Flyway tạo trước (create-schemas).
-- Tham chiếu sang schema khác (đơn, đối tác, biểu thuế) là uuid thường, không có khóa ngoại liên schema.
-- Số tiền NUMERIC(19,4), tỷ giá NUMERIC(19,8); mọi số tiền đi cùng đồng tiền (CHAR(3)).

-- Tỷ giá theo ngày. Duy nhất (currency, rate_date, source). is_carried_over: tỷ giá mang sang khi nguồn lỗi (R13).
CREATE TABLE exchange_rate (
    id             uuid           PRIMARY KEY,
    currency       char(3)        NOT NULL,
    rate_date      date           NOT NULL,
    rate_to_base   numeric(19,8)  NOT NULL CHECK (rate_to_base > 0),
    base_currency  char(3)        NOT NULL DEFAULT 'VND',
    source         varchar(40)    NOT NULL,
    is_carried_over boolean       NOT NULL DEFAULT false,
    is_manual      boolean        NOT NULL DEFAULT false,
    fetched_at     timestamptz    NOT NULL,
    created_at     timestamptz    NOT NULL DEFAULT now(),
    created_by     uuid,
    updated_at     timestamptz    NOT NULL DEFAULT now(),
    updated_by     uuid,
    version        bigint         NOT NULL DEFAULT 0,
    CONSTRAINT uq_exchange_rate_currency_date_source UNIQUE (currency, rate_date, source)
);
CREATE INDEX ix_exchange_rate_lookup ON exchange_rate (currency, rate_date DESC);

-- Bản sao tham chiếu từ sự kiện (events.md mục 4, finance.refs và finance.orders).
CREATE TABLE ref_order (
    id          uuid         PRIMARY KEY,
    no          varchar(40)  NOT NULL,
    partner_id  uuid         NOT NULL,
    branch_id   uuid         NOT NULL,
    currency    char(3)      NOT NULL,
    direction   varchar(10)  NOT NULL CHECK (direction IN ('IMPORT', 'EXPORT')),
    status      varchar(12)  NOT NULL,
    updated_at  timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE ref_partner (
    id          uuid         PRIMARY KEY,
    code        varchar(40)  NOT NULL,
    name        varchar(200) NOT NULL,
    status      varchar(10)  NOT NULL,
    updated_at  timestamptz  NOT NULL DEFAULT now()
);

-- Biểu thuế (copy của master tax_rate, cập nhật qua tax_rate.changed; id trùng id biểu thuế gốc).
CREATE TABLE ref_tax_rate (
    id             uuid          PRIMARY KEY,
    hs_code        varchar(20)   NOT NULL,
    tax_type       varchar(20)   NOT NULL CHECK (tax_type IN ('IMPORT_DUTY', 'VAT')),
    rate           numeric(9,6)  NOT NULL CHECK (rate >= 0 AND rate <= 1),
    effective_from date          NOT NULL,
    effective_to   date,
    updated_at     timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX ix_ref_tax_rate_lookup ON ref_tax_rate (hs_code, tax_type, effective_from);

-- Công nợ phải thu (AR) và phải trả (AP). 0 <= outstanding <= original (data-model.md).
CREATE TABLE account_item (
    id                 uuid           PRIMARY KEY,
    kind               varchar(2)     NOT NULL CHECK (kind IN ('AR', 'AP')),
    partner_id         uuid           NOT NULL,
    branch_id          uuid           NOT NULL,
    order_id           uuid,
    currency           char(3)        NOT NULL,
    original_amount    numeric(19,4)  NOT NULL CHECK (original_amount > 0),
    outstanding_amount numeric(19,4)  NOT NULL,
    base_amount        numeric(19,4),
    txn_date           date           NOT NULL,
    due_date           date,
    rate_id            uuid,
    status             varchar(10)    NOT NULL CHECK (status IN ('OPEN', 'PARTIAL', 'SETTLED', 'CANCELLED')),
    created_at         timestamptz    NOT NULL DEFAULT now(),
    created_by         uuid,
    updated_at         timestamptz    NOT NULL DEFAULT now(),
    updated_by         uuid,
    version            bigint         NOT NULL DEFAULT 0,
    CONSTRAINT ck_account_item_outstanding CHECK (outstanding_amount >= 0 AND outstanding_amount <= original_amount)
);
CREATE UNIQUE INDEX uq_account_item_order_kind ON account_item (order_id, kind) WHERE order_id IS NOT NULL;
CREATE INDEX ix_account_item_partner ON account_item (partner_id, currency, status);
CREATE INDEX ix_account_item_branch ON account_item (branch_id);

-- Khoản thanh toán. method MANUAL (ghi tay) hoặc RECON_FILE (từ tệp đối soát).
CREATE TABLE payment (
    id                      uuid           PRIMARY KEY,
    direction               varchar(3)     NOT NULL CHECK (direction IN ('IN', 'OUT')),
    partner_id              uuid           NOT NULL,
    branch_id               uuid           NOT NULL,
    currency                char(3)        NOT NULL,
    amount                  numeric(19,4)  NOT NULL CHECK (amount > 0),
    paid_at                 timestamptz    NOT NULL,
    method                  varchar(12)    NOT NULL CHECK (method IN ('MANUAL', 'RECON_FILE')),
    reconciliation_file_id  uuid,
    created_at              timestamptz    NOT NULL DEFAULT now(),
    created_by              uuid           NOT NULL,
    updated_at              timestamptz    NOT NULL DEFAULT now(),
    updated_by              uuid           NOT NULL,
    version                 bigint         NOT NULL DEFAULT 0
);
CREATE INDEX ix_payment_partner ON payment (partner_id, paid_at);

-- Phân bổ một khoản thanh toán vào một khoản công nợ. Tổng phân bổ của một thanh toán không vượt amount (service).
CREATE TABLE payment_allocation (
    id              uuid           PRIMARY KEY,
    payment_id      uuid           NOT NULL REFERENCES payment (id),
    account_item_id uuid           NOT NULL REFERENCES account_item (id),
    amount          numeric(19,4)  NOT NULL CHECK (amount > 0),
    rate_id         uuid,
    base_amount     numeric(19,4),
    partner_id      uuid           NOT NULL,
    branch_id       uuid           NOT NULL,
    currency        char(3)        NOT NULL,
    created_at      timestamptz    NOT NULL DEFAULT now()
);
CREATE INDEX ix_payment_allocation_item ON payment_allocation (account_item_id);
CREATE INDEX ix_payment_allocation_payment ON payment_allocation (payment_id);

-- Tệp đối soát. Chỉ lưu siêu dữ liệu và sha256; nội dung được phân tích đồng bộ khi nhận.
CREATE TABLE reconciliation_file (
    id           uuid          PRIMARY KEY,
    object_key    varchar(500),
    file_name    varchar(255)  NOT NULL,
    sha256       varchar(64)   NOT NULL,
    total_rows   integer       NOT NULL DEFAULT 0,
    matched_rows integer       NOT NULL DEFAULT 0,
    status       varchar(10)   NOT NULL CHECK (status IN ('QUEUED', 'RUNNING', 'DONE', 'FAILED')),
    branch_id    uuid          NOT NULL,
    partner_id   uuid,
    currency     char(3),
    created_at   timestamptz   NOT NULL DEFAULT now(),
    created_by   uuid          NOT NULL,
    version      bigint        NOT NULL DEFAULT 0
);

-- Lịch sử đánh giá lại công nợ (FR-023). Mỗi lần chạy ghi một dòng cho mỗi khoản mở; khóa duy nhất chống ghi trùng.
CREATE TABLE revaluation_entry (
    id                 uuid           PRIMARY KEY,
    run_date           date           NOT NULL,
    account_item_id    uuid           NOT NULL REFERENCES account_item (id),
    old_rate_id        uuid           NOT NULL,
    new_rate_id        uuid           NOT NULL,
    diff_base_amount   numeric(19,4)  NOT NULL,
    partner_id         uuid           NOT NULL,
    branch_id          uuid           NOT NULL,
    currency           char(3)        NOT NULL,
    created_at         timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT uq_revaluation_entry_run_item UNIQUE (run_date, account_item_id)
);
CREATE INDEX ix_revaluation_entry_branch ON revaluation_entry (branch_id, run_date);

-- Điểm dừng của job theo lô (R21): job chạy lại từ next_index, không bắt đầu lại từ đầu.
CREATE TABLE batch_checkpoint (
    job_name    varchar(64)  NOT NULL,
    run_key     varchar(32)  NOT NULL,
    next_index  integer      NOT NULL DEFAULT 0 CHECK (next_index >= 0),
    status      varchar(10)  NOT NULL CHECK (status IN ('RUNNING', 'DONE', 'FAILED')),
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (job_name, run_key)
);

-- Tính thuế (R14, FR-021). ESTIMATE khi duyệt đơn; FINAL khi thông quan. Chỉ một dòng FINAL cho mỗi (dòng hàng, loại thuế).
CREATE TABLE tax_calculation (
    id              uuid           PRIMARY KEY,
    order_id        uuid           NOT NULL,
    order_line_id   uuid           NOT NULL,
    hs_code         varchar(20)    NOT NULL,
    tax_type        varchar(20)    NOT NULL CHECK (tax_type IN ('IMPORT_DUTY', 'VAT')),
    tax_rate_id     uuid           NOT NULL,
    basis_amount    numeric(19,4)  NOT NULL,
    tax_amount      numeric(19,4)  NOT NULL,
    calc_date       date           NOT NULL,
    stage           varchar(8)     NOT NULL CHECK (stage IN ('ESTIMATE', 'FINAL')),
    currency        char(3)        NOT NULL,
    rate_id         uuid,
    base_tax_amount numeric(19,4),
    branch_id       uuid           NOT NULL,
    partner_id      uuid           NOT NULL,
    created_at      timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT uq_tax_calculation_stage UNIQUE (order_line_id, tax_type, stage)
);
CREATE INDEX ix_tax_calculation_order ON tax_calculation (order_id, stage);
