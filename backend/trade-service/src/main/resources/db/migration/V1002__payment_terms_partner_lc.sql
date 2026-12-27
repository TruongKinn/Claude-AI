-- Điều khoản thanh toán, xác nhận đơn của đối tác, thư tín dụng (L/C) và job định kỳ của trade-service
-- (docs/superpowers/specs/2026-12-26-six-features-design.md: F1, F4, F6). Chỉ thêm mới.

-- F1: điều khoản thanh toán của hợp đồng, theo thứ tự seq (từ 0). Tổng percent = 100 do ứng dụng kiểm tra.
CREATE TABLE contract_payment_term (
    contract_id   uuid         NOT NULL REFERENCES contract (id),
    seq           integer      NOT NULL CHECK (seq >= 0),
    percent       numeric(5,2) NOT NULL CHECK (percent > 0 AND percent <= 100),
    trigger_event varchar(20)  NOT NULL CHECK (trigger_event IN ('ORDER_DATE', 'BL_DATE', 'ARRIVAL_DATE')),
    days          integer      NOT NULL CHECK (days BETWEEN 0 AND 365),
    PRIMARY KEY (contract_id, seq)
);

-- F4: phản hồi của đối tác trên đơn.
ALTER TABLE trade_order ADD COLUMN partner_confirmation varchar(20) NOT NULL DEFAULT 'PENDING'
    CHECK (partner_confirmation IN ('PENDING', 'CONFIRMED', 'CHANGE_REQUESTED'));
ALTER TABLE trade_order ADD COLUMN partner_note varchar(1000);
ALTER TABLE trade_order ADD COLUMN partner_responded_at timestamptz;

-- F6: thư tín dụng. contract_no, partner_id, branch_id, direction, currency chụp từ hợp đồng lúc tạo (như trade_order).
-- amount mã hóa AES-256-GCM ở ứng dụng (vn.xnk.common.crypto) nên là varchar và không có CHECK.
CREATE TABLE letter_of_credit (
    id                   uuid          PRIMARY KEY,
    lc_no                varchar(50)   NOT NULL,
    contract_id          uuid          NOT NULL REFERENCES contract (id),
    contract_no          varchar(30)   NOT NULL,
    order_id             uuid          REFERENCES trade_order (id),
    partner_id           uuid          NOT NULL,
    branch_id            uuid          NOT NULL,
    direction            varchar(10)   NOT NULL CHECK (direction IN ('IMPORT', 'EXPORT')),
    issuing_bank         varchar(200)  NOT NULL,
    advising_bank        varchar(200),
    currency             char(3)       NOT NULL,
    amount               varchar(256)  NOT NULL,
    tolerance_percent    numeric(4,2)  CHECK (tolerance_percent >= 0),
    issue_date           date          NOT NULL,
    expiry_date          date          NOT NULL,
    latest_shipment_date date          NOT NULL,
    presentation_days    integer       NOT NULL DEFAULT 21 CHECK (presentation_days BETWEEN 1 AND 90),
    shipped_date         date,
    status               varchar(20)   NOT NULL CHECK (status IN ('DRAFT', 'ISSUED', 'PRESENTED', 'DISCREPANT',
                                                                  'ACCEPTED', 'PAID', 'CANCELLED')),
    note                 varchar(1000),
    created_at           timestamptz   NOT NULL DEFAULT now(),
    created_by           varchar(100)  NOT NULL DEFAULT 'system',
    updated_at           timestamptz   NOT NULL DEFAULT now(),
    updated_by           varchar(100)  NOT NULL DEFAULT 'system',
    version              bigint        NOT NULL DEFAULT 0,
    CONSTRAINT uq_letter_of_credit_no UNIQUE (contract_id, lc_no),
    CONSTRAINT ck_letter_of_credit_dates CHECK (issue_date <= latest_shipment_date
                                                AND latest_shipment_date <= expiry_date)
);
CREATE INDEX ix_letter_of_credit_order ON letter_of_credit (order_id);
CREATE INDEX ix_letter_of_credit_partner ON letter_of_credit (partner_id);
CREATE INDEX ix_letter_of_credit_branch ON letter_of_credit (branch_id);
CREATE INDEX ix_letter_of_credit_expiry ON letter_of_credit (expiry_date, id);

-- Lịch sử trạng thái L/C: chỉ thêm (trigger bên dưới, cùng cách với logistics.document_status_history).
CREATE TABLE lc_status_history (
    id          uuid          PRIMARY KEY,
    lc_id       uuid          NOT NULL REFERENCES letter_of_credit (id),
    from_status varchar(20),
    to_status   varchar(20)   NOT NULL,
    actor_id    uuid          NOT NULL,
    note        varchar(1000),
    at          timestamptz   NOT NULL
);
CREATE INDEX ix_lc_status_history_lc ON lc_status_history (lc_id, at);

CREATE FUNCTION trade.lc_status_history_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'trade.lc_status_history là chỉ thêm: % bị chặn', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER lc_status_history_no_update
    BEFORE UPDATE ON trade.lc_status_history
    FOR EACH ROW EXECUTE FUNCTION trade.lc_status_history_block_mutation();

CREATE TRIGGER lc_status_history_no_delete
    BEFORE DELETE ON trade.lc_status_history
    FOR EACH ROW EXECUTE FUNCTION trade.lc_status_history_block_mutation();

CREATE TRIGGER lc_status_history_no_truncate
    BEFORE TRUNCATE ON trade.lc_status_history
    FOR EACH STATEMENT EXECUTE FUNCTION trade.lc_status_history_block_mutation();

-- Mốc nhắc đã gửi. Khóa chính chặn gửi trùng; hạn đổi (tu chỉnh L/C) thì các mốc của hạn mới được nhắc lại từ đầu.
CREATE TABLE lc_reminder_log (
    lc_id         uuid        NOT NULL REFERENCES letter_of_credit (id),
    deadline_type varchar(20) NOT NULL CHECK (deadline_type IN ('LATEST_SHIPMENT', 'PRESENTATION', 'EXPIRY')),
    deadline      date        NOT NULL,
    milestone     integer     NOT NULL CHECK (milestone IN (7, 3, 1, 0)),
    sent_at       timestamptz NOT NULL,
    PRIMARY KEY (lc_id, deadline_type, deadline, milestone)
);

-- Lịch sử chạy và lịch của job định kỳ (xnk-common jobs), giống finance-service và logistics-service.
CREATE TABLE job_run (
    id              uuid         PRIMARY KEY,
    job_name        varchar(100) NOT NULL,
    trigger_type    varchar(20)  NOT NULL CHECK (trigger_type IN ('SCHEDULED', 'MANUAL')),
    status          varchar(20)  NOT NULL CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED')),
    started_at      timestamptz  NOT NULL,
    finished_at     timestamptz,
    duration_ms     bigint,
    processed_count integer,
    failed_count    integer,
    error_message   varchar(500),
    triggered_by    varchar(100)
);
CREATE INDEX ix_job_run_job_started ON job_run (job_name, started_at DESC);
CREATE INDEX ix_job_run_job_status_started ON job_run (job_name, status, started_at DESC);
CREATE INDEX ix_job_run_running ON job_run (job_name) WHERE status = 'RUNNING';

CREATE TABLE job_schedule (
    job_name    varchar(100) PRIMARY KEY,
    cron        varchar(100) NOT NULL,
    time_zone   varchar(64)  NOT NULL,
    enabled     boolean      NOT NULL DEFAULT true,
    updated_by  varchar(100),
    updated_at  timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE job_schedule_history (
    id            uuid         PRIMARY KEY,
    job_name      varchar(100) NOT NULL,
    old_cron      varchar(100),
    new_cron      varchar(100) NOT NULL,
    old_time_zone varchar(64),
    new_time_zone varchar(64)  NOT NULL,
    old_enabled   boolean,
    new_enabled   boolean      NOT NULL,
    changed_by    varchar(100) NOT NULL,
    changed_at    timestamptz  NOT NULL,
    reason        varchar(300)
);
CREATE INDEX ix_job_schedule_history_job ON job_schedule_history (job_name, changed_at DESC);

-- Thu hồi quyền sửa và xóa lịch sử của vai trò ứng dụng (xnk_trade), chỉ khi vai trò đã tồn tại.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_trade') THEN
        REVOKE UPDATE, DELETE, TRUNCATE ON trade.lc_status_history FROM xnk_trade;
        GRANT SELECT, INSERT ON trade.lc_status_history TO xnk_trade;
    END IF;
END
$$;
