-- V1001: ngày miễn phí và phí lưu container, chứng từ do đối tác nộp
-- (docs/superpowers/specs/2026-12-26-six-features-design.md, F2 và F4).

-- Ngày miễn phí NULL nghĩa là không theo dõi loại phí đó. Đơn giá được mã hóa (MoneyAmountConverter) nên cột là varchar.
ALTER TABLE shipment
    ADD COLUMN demurrage_free_days  integer      CHECK (demurrage_free_days BETWEEN 0 AND 90),
    ADD COLUMN detention_free_days  integer      CHECK (detention_free_days BETWEEN 0 AND 90),
    ADD COLUMN demurrage_daily_rate varchar(256),
    ADD COLUMN detention_daily_rate varchar(256),
    ADD COLUMN free_time_currency   varchar(3)   CHECK (free_time_currency ~ '^[A-Z]{3}$'),
    ADD CONSTRAINT shipment_free_time_sea_chk CHECK (
        mode = 'SEA' OR (demurrage_free_days IS NULL AND detention_free_days IS NULL)),
    ADD CONSTRAINT shipment_free_time_currency_chk CHECK (
        free_time_currency IS NOT NULL OR (demurrage_daily_rate IS NULL AND detention_daily_rate IS NULL));

-- Ngày lấy container khỏi cảng và ngày trả vỏ (ngày nghiệp vụ theo giờ Việt Nam).
ALTER TABLE container
    ADD COLUMN gate_out_date       date,
    ADD COLUMN empty_returned_date date,
    ADD CONSTRAINT container_milestones_chk CHECK (
        empty_returned_date IS NULL
        OR (gate_out_date IS NOT NULL AND empty_returned_date >= gate_out_date));

-- Log nhắc: mỗi container, mỗi loại phí tối đa một nhắc mỗi ngày. Khóa theo số container (không theo id) để việc bỏ rồi
-- thêm lại container trong ngày không gây nhắc trùng.
CREATE TABLE container_free_time_reminder_log (
    id           uuid         PRIMARY KEY,
    shipment_id  uuid         NOT NULL REFERENCES shipment (id),
    container_no varchar(20)  NOT NULL,
    kind         varchar(10)  NOT NULL CHECK (kind IN ('DEMURRAGE', 'DETENTION')),
    remind_on    date         NOT NULL,
    event_type   varchar(50)  NOT NULL,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT container_free_time_reminder_once_uq UNIQUE (shipment_id, container_no, kind, remind_on)
);
CREATE INDEX ix_container_free_time_reminder_day ON container_free_time_reminder_log (remind_on);

-- Nguồn chứng từ: nhân viên lập (INTERNAL) hoặc đối tác tự nộp (PARTNER).
ALTER TABLE document
    ADD COLUMN source varchar(10) NOT NULL DEFAULT 'INTERNAL' CHECK (source IN ('INTERNAL', 'PARTNER')),
    ADD CONSTRAINT document_partner_type_chk CHECK (source <> 'PARTNER' OR type <> 'CUSTOMS_DECLARATION');

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_logistics') THEN
        GRANT SELECT, INSERT ON logistics.container_free_time_reminder_log TO xnk_logistics;
    END IF;
END
$$;
