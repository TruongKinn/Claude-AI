-- V1: chứng từ (data-model.md mục 3, R9, R18, R19). Schema logistics được Flyway tạo trước (create-schemas).
-- Cột khóa lạc quan "version" có ở document; document_file dùng "version" làm số phiên bản của tệp (data-model.md).

-- Chứng từ. CHECK approved_by ngăn người lập hoặc người nộp tự duyệt, kể cả khi bỏ qua tầng service (FR-012, R9).
CREATE TABLE document (
    id              uuid         PRIMARY KEY,
    no              varchar(40)  NOT NULL UNIQUE,
    type            varchar(30)  NOT NULL CHECK (type IN ('COMMERCIAL_INVOICE', 'PACKING_LIST', 'BILL_OF_LADING',
                                                          'AIR_WAYBILL', 'CERTIFICATE_OF_ORIGIN', 'CUSTOMS_DECLARATION')),
    order_id        uuid         NOT NULL,
    shipment_id     uuid,
    partner_id      uuid         NOT NULL,
    branch_id       uuid         NOT NULL,
    status          varchar(12)  NOT NULL DEFAULT 'DRAFT'
                                 CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'SUPERSEDED')),
    note            varchar(1000),
    created_by      uuid         NOT NULL,
    submitted_by    uuid,
    approved_by     uuid,
    reject_reason   varchar(1000),
    current_version integer      NOT NULL DEFAULT 1 CHECK (current_version >= 1),
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    updated_by      uuid         NOT NULL,
    version         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT document_approved_by_chk CHECK (
        approved_by IS NULL
        OR (approved_by <> created_by AND approved_by IS DISTINCT FROM submitted_by))
);
CREATE INDEX ix_document_branch ON document (branch_id, created_at);
CREATE INDEX ix_document_partner ON document (partner_id, created_at);
CREATE INDEX ix_document_order ON document (order_id);

-- Tệp đính kèm. object_key trỏ tới MinIO; sha256 phát hiện thay đổi (FR-015); scan_status do ClamAV đặt (R19).
CREATE TABLE document_file (
    id           uuid         PRIMARY KEY,
    document_id  uuid         NOT NULL REFERENCES document (id),
    version      integer      NOT NULL CHECK (version >= 1),
    file_name    varchar(255) NOT NULL,
    object_key   varchar(500) NOT NULL UNIQUE,
    sha256       varchar(64)  NOT NULL,
    size_bytes   bigint       NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 20971520),
    content_type varchar(100) NOT NULL CHECK (content_type IN ('application/pdf',
                                                               'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                                                               'image/png', 'image/jpeg')),
    scan_status  varchar(10)  NOT NULL DEFAULT 'PENDING' CHECK (scan_status IN ('PENDING', 'CLEAN', 'INFECTED')),
    uploaded_by  uuid         NOT NULL,
    uploaded_at  timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX ix_document_file_document ON document_file (document_id, version);
CREATE INDEX ix_document_file_scan ON document_file (scan_status) WHERE scan_status = 'PENDING';

-- Lịch sử trạng thái: chỉ thêm (FR-013). Trigger chặn sửa và xóa ở mức dữ liệu, như platform.audit_log.
CREATE TABLE document_status_history (
    id          uuid          PRIMARY KEY,
    document_id uuid          NOT NULL REFERENCES document (id),
    from_status varchar(12),
    to_status   varchar(12)   NOT NULL,
    actor_id    uuid          NOT NULL,
    reason      varchar(1000),
    at          timestamptz   NOT NULL
);
CREATE INDEX ix_document_status_history_document ON document_status_history (document_id, at);

CREATE OR REPLACE FUNCTION logistics.document_status_history_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'logistics.document_status_history là chỉ thêm: % bị chặn', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER document_status_history_no_update
    BEFORE UPDATE ON logistics.document_status_history
    FOR EACH ROW EXECUTE FUNCTION logistics.document_status_history_block_mutation();

CREATE TRIGGER document_status_history_no_delete
    BEFORE DELETE ON logistics.document_status_history
    FOR EACH ROW EXECUTE FUNCTION logistics.document_status_history_block_mutation();

CREATE TRIGGER document_status_history_no_truncate
    BEFORE TRUNCATE ON logistics.document_status_history
    FOR EACH STATEMENT EXECUTE FUNCTION logistics.document_status_history_block_mutation();

-- Bản sao tham chiếu từ master, trade (sự kiện; R11). Không có khóa ngoại liên schema (data-model.md mục 0).
CREATE TABLE ref_order (
    id         uuid         PRIMARY KEY,
    no         varchar(40)  NOT NULL,
    partner_id uuid         NOT NULL,
    branch_id  uuid         NOT NULL,
    currency   char(3)      NOT NULL,
    direction  varchar(10)  NOT NULL,
    status     varchar(12)  NOT NULL DEFAULT 'APPROVED',
    updated_at timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX ix_ref_order_partner ON ref_order (partner_id);

CREATE TABLE ref_partner (
    id         uuid         PRIMARY KEY,
    code       varchar(30)  NOT NULL,
    name       varchar(200) NOT NULL,
    status     varchar(12)  NOT NULL DEFAULT 'ACTIVE',
    updated_at timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE ref_branch (
    id         uuid         PRIMARY KEY,
    code       varchar(20)  NOT NULL,
    name       varchar(200) NOT NULL,
    timezone   varchar(50)  NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    status     varchar(10)  NOT NULL DEFAULT 'ACTIVE',
    updated_at timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE ref_product (
    id         uuid         PRIMARY KEY,
    sku        varchar(50)  NOT NULL,
    name       varchar(200) NOT NULL,
    hs_code    varchar(20),
    status     varchar(10)  NOT NULL DEFAULT 'ACTIVE',
    updated_at timestamptz  NOT NULL DEFAULT now()
);

-- Thu hồi quyền sửa và xóa lịch sử của vai trò ứng dụng (xnk_logistics), chỉ khi vai trò đã tồn tại.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_logistics') THEN
        GRANT USAGE ON SCHEMA logistics TO xnk_logistics;
        REVOKE UPDATE, DELETE, TRUNCATE ON logistics.document_status_history FROM xnk_logistics;
        GRANT SELECT, INSERT ON logistics.document_status_history TO xnk_logistics;
    END IF;
END
$$;
