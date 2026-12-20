-- V5: nhắc chứng từ thiếu cho lô hàng (docs/superpowers/specs/2026-12-20-shipment-document-reminder-design.md).

-- Log nhắc: chống gửi trùng khi job chạy lại trong cùng ngày. document_type = 'ALL' cho nhắc quá ETA (gộp các loại).
CREATE TABLE shipment_reminder_log (
    id                uuid         PRIMARY KEY,
    shipment_id       uuid         NOT NULL REFERENCES shipment (id),
    document_type     varchar(30)  NOT NULL CHECK (document_type IN ('COMMERCIAL_INVOICE', 'PACKING_LIST', 'BILL_OF_LADING',
                                                                     'AIR_WAYBILL', 'CERTIFICATE_OF_ORIGIN',
                                                                     'CUSTOMS_DECLARATION', 'ALL')),
    remind_on         date         NOT NULL,
    recipient_user_id uuid         NOT NULL,
    kind              varchar(20)  NOT NULL CHECK (kind IN ('DOCUMENT_MISSING', 'OVERDUE_DOCUMENTS')),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT shipment_reminder_once_uq UNIQUE (shipment_id, document_type, remind_on, kind)
);

-- Lịch sử ETA: chỉ thêm, như shipment_status_history (chặn sửa và xóa ở mức dữ liệu).
CREATE TABLE shipment_eta_history (
    id          uuid         PRIMARY KEY,
    shipment_id uuid         NOT NULL REFERENCES shipment (id),
    old_eta     timestamptz,
    new_eta     timestamptz,
    actor_id    uuid         NOT NULL,
    at          timestamptz  NOT NULL
);
CREATE INDEX ix_shipment_eta_history_shipment ON shipment_eta_history (shipment_id, at);

CREATE OR REPLACE FUNCTION logistics.shipment_eta_history_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'logistics.shipment_eta_history là chỉ thêm: % bị chặn', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER shipment_eta_history_no_update
    BEFORE UPDATE ON logistics.shipment_eta_history
    FOR EACH ROW EXECUTE FUNCTION logistics.shipment_eta_history_block_mutation();

CREATE TRIGGER shipment_eta_history_no_delete
    BEFORE DELETE ON logistics.shipment_eta_history
    FOR EACH ROW EXECUTE FUNCTION logistics.shipment_eta_history_block_mutation();

CREATE TRIGGER shipment_eta_history_no_truncate
    BEFORE TRUNCATE ON logistics.shipment_eta_history
    FOR EACH STATEMENT EXECUTE FUNCTION logistics.shipment_eta_history_block_mutation();

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_logistics') THEN
        REVOKE UPDATE, DELETE, TRUNCATE ON logistics.shipment_eta_history FROM xnk_logistics;
        GRANT SELECT, INSERT ON logistics.shipment_eta_history TO xnk_logistics;
        GRANT SELECT, INSERT ON logistics.shipment_reminder_log TO xnk_logistics;
    END IF;
END
$$;
