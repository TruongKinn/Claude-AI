-- V1: nhật ký kiểm toán chỉ thêm (data-model.md mục 5, audit_log; R11, R18; FR-030, FR-031, FR-032).
-- Schema platform, được Flyway tạo trước (create-schemas) và tạo lại an toàn ở đây.

CREATE SCHEMA IF NOT EXISTS platform;

CREATE TABLE platform.audit_log (
    id              uuid           PRIMARY KEY,
    occurred_at     timestamptz    NOT NULL,
    kind            varchar(16)    NOT NULL,
    actor_id        uuid,
    actor_name      varchar(255),
    branch_id       uuid,
    partner_id      uuid,
    action          varchar(64)    NOT NULL,
    entity_type     varchar(64)    NOT NULL,
    entity_id       varchar(128)   NOT NULL,
    before          jsonb,
    after           jsonb,
    trace_id        varchar(64),
    source_event_id uuid           NOT NULL,
    CONSTRAINT audit_log_kind_chk CHECK (kind IN ('CHANGE', 'ACCESS')),
    -- Duy nhất source_event_id để consumer idempotent (xnk.audit.v1 có thể giao lặp).
    CONSTRAINT audit_log_source_event_uk UNIQUE (source_event_id)
);

CREATE INDEX audit_log_entity_idx    ON platform.audit_log (entity_type, entity_id, occurred_at);
CREATE INDEX audit_log_actor_idx     ON platform.audit_log (actor_id, occurred_at);
CREATE INDEX audit_log_branch_idx    ON platform.audit_log (branch_id, occurred_at);
CREATE INDEX audit_log_occurred_idx  ON platform.audit_log (occurred_at);

-- Chặn sửa và xóa ở mức dữ liệu, kể cả khi một tài khoản có quyền ghi bị lộ.
-- Trigger áp dụng cho mọi vai trò, kể cả chủ sở hữu bảng (quyền REVOKE không có tác dụng với chủ sở hữu).
CREATE OR REPLACE FUNCTION platform.audit_log_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'platform.audit_log là chỉ thêm: % bị chặn', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER audit_log_no_update
    BEFORE UPDATE ON platform.audit_log
    FOR EACH ROW EXECUTE FUNCTION platform.audit_log_block_mutation();

CREATE TRIGGER audit_log_no_delete
    BEFORE DELETE ON platform.audit_log
    FOR EACH ROW EXECUTE FUNCTION platform.audit_log_block_mutation();

CREATE TRIGGER audit_log_no_truncate
    BEFORE TRUNCATE ON platform.audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION platform.audit_log_block_mutation();

-- Thu hồi quyền sửa và xóa của vai trò ứng dụng (xnk_platform, khớp DB_USERNAME mặc định).
-- Chỉ áp dụng khi vai trò đã tồn tại, để migration chạy được trên máy phát triển chưa có vai trò.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_platform') THEN
        GRANT USAGE ON SCHEMA platform TO xnk_platform;
        REVOKE UPDATE, DELETE, TRUNCATE ON platform.audit_log FROM xnk_platform;
        GRANT SELECT, INSERT ON platform.audit_log TO xnk_platform;
    END IF;
END
$$;
