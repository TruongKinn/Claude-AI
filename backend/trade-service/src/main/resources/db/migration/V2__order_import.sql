-- Nhập đơn hàng loạt từ XLSX (FR-009, R21). Bảng batch_checkpoint là bản sao của finance-service, dùng để job chạy tiếp
-- từ điểm dừng. Khóa duy nhất theo sha256 của tệp làm nhập lại cùng một tệp không tạo job mới.

-- Điểm dừng của job nền (cùng cấu trúc với finance-service V1). run_key là id của job bỏ dấu gạch ngang (32 ký tự).
CREATE TABLE batch_checkpoint (
    job_name    varchar(64)  NOT NULL,
    run_key     varchar(32)  NOT NULL,
    next_index  integer      NOT NULL DEFAULT 0 CHECK (next_index >= 0),
    status      varchar(10)  NOT NULL CHECK (status IN ('RUNNING', 'DONE', 'FAILED')),
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (job_name, run_key)
);

CREATE TABLE order_import_job (
    id               uuid          PRIMARY KEY,
    requested_by     varchar(100)  NOT NULL,
    file_sha256      char(64)      NOT NULL,
    file_name        varchar(255)  NOT NULL,
    file_object_key  varchar(255)  NOT NULL,
    file_size        bigint        NOT NULL CHECK (file_size > 0),
    status           varchar(10)   NOT NULL CHECK (status IN ('QUEUED', 'RUNNING', 'DONE', 'FAILED')),
    total_rows       integer       NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
    ok_rows          integer       NOT NULL DEFAULT 0 CHECK (ok_rows >= 0),
    error_rows       integer       NOT NULL DEFAULT 0 CHECK (error_rows >= 0),
    created_at       timestamptz   NOT NULL DEFAULT now(),
    finished_at      timestamptz,
    -- Nhập lại cùng một tệp trả về job cũ, không tạo job và đơn mới.
    CONSTRAINT uq_order_import_job_sha256 UNIQUE (file_sha256)
);
CREATE INDEX ix_order_import_job_requester ON order_import_job (requested_by, created_at DESC, id DESC);

-- Lỗi theo dòng (FR-009). Một dòng chỉ có tối đa một lỗi; ghi lại bằng ON CONFLICT DO NOTHING khi chạy tiếp.
CREATE TABLE order_import_error (
    id          uuid           PRIMARY KEY,
    job_id      uuid           NOT NULL REFERENCES order_import_job (id),
    row_no      integer        NOT NULL CHECK (row_no >= 0),
    field       varchar(60),
    message     varchar(1000)  NOT NULL,
    created_at  timestamptz    NOT NULL DEFAULT now(),
    CONSTRAINT uq_order_import_error_row UNIQUE (job_id, row_no)
);
