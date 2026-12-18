-- Hợp đồng, đơn hàng và bản sao tham chiếu (data-model.md mục 2). Schema trade (flyway default-schema).
-- Tham chiếu sang master-service chỉ là uuid thường, không khóa ngoại liên schema (data-model.md mục 0).

CREATE SEQUENCE contract_no_seq;
CREATE SEQUENCE trade_order_no_seq;

CREATE TABLE contract (
    id              uuid          PRIMARY KEY,
    no              varchar(30)   NOT NULL UNIQUE,
    partner_id      uuid          NOT NULL,
    branch_id       uuid          NOT NULL,
    direction       varchar(10)   NOT NULL CHECK (direction IN ('IMPORT', 'EXPORT')),
    incoterm        varchar(3)    NOT NULL CHECK (incoterm IN ('EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP',
                                                                'FAS', 'FOB', 'CFR', 'CIF')),
    incoterm_place  varchar(200),
    currency        char(3)       NOT NULL,
    total_value     numeric(19,4) NOT NULL CHECK (total_value > 0),
    signed_date     date          NOT NULL,
    valid_from      date,
    valid_to        date,
    status          varchar(20)   NOT NULL CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED',
                                                             'CANCELLED', 'CLOSED')),
    submitted_by    uuid,
    approved_by     uuid,
    reject_reason   varchar(1000),
    created_at      timestamptz   NOT NULL DEFAULT now(),
    created_by      varchar(100)  NOT NULL DEFAULT 'system',
    updated_at      timestamptz   NOT NULL DEFAULT now(),
    updated_by      varchar(100)  NOT NULL DEFAULT 'system',
    version         bigint        NOT NULL DEFAULT 0,
    CONSTRAINT ck_contract_validity CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from),
    -- FR-012: người nộp không được tự duyệt.
    CONSTRAINT ck_contract_no_self_approval CHECK (approved_by IS NULL OR submitted_by IS NULL
                                                   OR approved_by <> submitted_by)
);
CREATE INDEX ix_contract_partner ON contract (partner_id);
CREATE INDEX ix_contract_branch ON contract (branch_id);

-- Mỗi lần nộp (kể cả nộp lại sau khi sửa) một dòng; ngưỡng được chụp tại thời điểm nộp (FR-007).
CREATE TABLE contract_approval (
    id                 uuid          PRIMARY KEY,
    contract_id        uuid          NOT NULL REFERENCES contract (id),
    submission_no      integer       NOT NULL CHECK (submission_no >= 1),
    required_role     varchar(30)   CHECK (required_role IS NULL OR required_role = 'GIAM_DOC_XNK'),
    threshold_snapshot numeric(19,4),
    decided_by         uuid,
    decision           varchar(10)   CHECK (decision IS NULL OR decision IN ('APPROVED', 'REJECTED')),
    decided_at         timestamptz,
    created_at         timestamptz   NOT NULL DEFAULT now(),
    created_by         varchar(100)  NOT NULL DEFAULT 'system',
    updated_at         timestamptz   NOT NULL DEFAULT now(),
    updated_by         varchar(100)  NOT NULL DEFAULT 'system',
    version            bigint        NOT NULL DEFAULT 0,
    CONSTRAINT uq_contract_approval_submission UNIQUE (contract_id, submission_no)
);

CREATE TABLE trade_order (
    id            uuid          PRIMARY KEY,
    no            varchar(30)   NOT NULL UNIQUE,
    contract_id   uuid          NOT NULL REFERENCES contract (id),
    partner_id    uuid          NOT NULL,
    branch_id     uuid          NOT NULL,
    direction     varchar(10)   NOT NULL CHECK (direction IN ('IMPORT', 'EXPORT')),
    currency      char(3)       NOT NULL,
    order_date    date          NOT NULL,
    total_amount  numeric(19,4) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    status        varchar(20)   NOT NULL CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED',
                                                           'IN_FULFILLMENT', 'COMPLETED', 'CANCELLED')),
    submitted_by  uuid,
    approved_by   uuid,
    reject_reason varchar(1000),
    cancel_reason varchar(1000),
    created_at    timestamptz   NOT NULL DEFAULT now(),
    created_by    varchar(100)  NOT NULL DEFAULT 'system',
    updated_at    timestamptz   NOT NULL DEFAULT now(),
    updated_by    varchar(100)  NOT NULL DEFAULT 'system',
    version       bigint        NOT NULL DEFAULT 0,
    CONSTRAINT ck_order_no_self_approval CHECK (approved_by IS NULL OR submitted_by IS NULL
                                                OR approved_by <> submitted_by)
);
CREATE INDEX ix_trade_order_contract ON trade_order (contract_id);
CREATE INDEX ix_trade_order_partner ON trade_order (partner_id);
CREATE INDEX ix_trade_order_branch ON trade_order (branch_id);

CREATE TABLE order_line (
    id          uuid          PRIMARY KEY,
    order_id    uuid          NOT NULL REFERENCES trade_order (id),
    line_no     integer       NOT NULL CHECK (line_no >= 1),
    product_id  uuid          NOT NULL,
    product_sku varchar(50)   NOT NULL,
    hs_code     varchar(20)   NOT NULL,
    unit        varchar(20),
    quantity    numeric(19,4) NOT NULL CHECK (quantity > 0),
    unit_price  numeric(19,4) NOT NULL CHECK (unit_price >= 0),
    line_total  numeric(19,4) NOT NULL CHECK (line_total >= 0),
    created_at  timestamptz   NOT NULL DEFAULT now(),
    created_by  varchar(100)  NOT NULL DEFAULT 'system',
    updated_at  timestamptz   NOT NULL DEFAULT now(),
    updated_by  varchar(100)  NOT NULL DEFAULT 'system',
    version     bigint        NOT NULL DEFAULT 0,
    CONSTRAINT uq_order_line_no UNIQUE (order_id, line_no)
);

-- Bản sao tối thiểu, cập nhật qua sự kiện partner.changed, branch.changed, product.changed (R15).
CREATE TABLE ref_partner (
    id         uuid         PRIMARY KEY,
    code       varchar(30)  NOT NULL,
    name       varchar(200) NOT NULL,
    status     varchar(12)  NOT NULL,
    updated_at timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE ref_branch (
    id         uuid         PRIMARY KEY,
    code       varchar(20)  NOT NULL,
    name       varchar(200) NOT NULL,
    status     varchar(12)  NOT NULL,
    updated_at timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE ref_product (
    id         uuid         PRIMARY KEY,
    sku        varchar(50)  NOT NULL,
    name       varchar(200) NOT NULL,
    unit       varchar(20),
    hs_code    varchar(20)  NOT NULL,
    status     varchar(12)  NOT NULL,
    updated_at timestamptz  NOT NULL DEFAULT now()
);
