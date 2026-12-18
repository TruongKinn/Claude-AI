-- V2: thông báo, báo cáo nền, trạng thái chỉ mục tìm kiếm (data-model.md mục 5; FR-026 đến FR-028; R16, R22).
-- Bảng phụ trợ (notification_recipient, document_context, search_document) để consumer dựng lại được
-- người nhận và chỉ mục từ PostgreSQL mà không gọi service khác (R16, R21).

-- Bản sao phạm vi của người dùng để chọn người nhận thông báo. Cập nhật từ user.scope_changed.
CREATE TABLE platform.notification_recipient (
    user_id         uuid           PRIMARY KEY,
    keycloak_sub    varchar(128)   NOT NULL UNIQUE,
    realm           varchar(16)    NOT NULL,
    partner_id      uuid,
    branch_ids      uuid[]         NOT NULL DEFAULT '{}',
    permissions     text[]         NOT NULL DEFAULT '{}',
    email           varchar(255),
    locale          varchar(8)     NOT NULL DEFAULT 'vi',
    updated_at      timestamptz    NOT NULL,
    CONSTRAINT notification_recipient_realm_chk CHECK (realm IN ('INTERNAL', 'PARTNER'))
);

-- Người lập chứng từ (document.submitted), để thông báo khi chứng từ bị từ chối hoặc duyệt.
CREATE TABLE platform.document_context (
    document_id     uuid           PRIMARY KEY,
    submitted_by    uuid           NOT NULL,
    partner_id      uuid,
    branch_id       uuid,
    updated_at      timestamptz    NOT NULL
);

CREATE TABLE platform.notification (
    id              uuid           PRIMARY KEY,
    user_id         uuid           NOT NULL,
    type            varchar(64)    NOT NULL,
    title           varchar(255)   NOT NULL,
    body            varchar(2000),
    link            varchar(512),
    event_id        uuid           NOT NULL,
    created_at      timestamptz    NOT NULL,
    read_at         timestamptz,
    email_status    varchar(16)    NOT NULL DEFAULT 'NONE',
    CONSTRAINT notification_email_status_chk CHECK (email_status IN ('NONE', 'SENT', 'FAILED', 'SKIPPED')),
    -- Chống tạo trùng thông báo khi sự kiện giao lặp (data-model.md: duy nhất (user_id, event_id)).
    CONSTRAINT notification_user_event_uk UNIQUE (user_id, event_id)
);

CREATE INDEX notification_user_created_idx ON platform.notification (user_id, created_at DESC);
CREATE INDEX notification_user_unread_idx  ON platform.notification (user_id) WHERE read_at IS NULL;

CREATE TABLE platform.notification_preference (
    id              uuid           PRIMARY KEY,
    user_id         uuid           NOT NULL,
    type            varchar(64)    NOT NULL,
    in_app          boolean        NOT NULL DEFAULT true,
    email           boolean        NOT NULL DEFAULT true,
    CONSTRAINT notification_preference_uk UNIQUE (user_id, type)
);

CREATE TABLE platform.report_job (
    id              uuid           PRIMARY KEY,
    requested_by    uuid           NOT NULL,
    type            varchar(32)    NOT NULL,
    params          jsonb,
    status          varchar(16)    NOT NULL,
    object_key      varchar(512),
    error           varchar(1000),
    created_at      timestamptz    NOT NULL,
    finished_at     timestamptz,
    CONSTRAINT report_job_status_chk CHECK (status IN ('QUEUED', 'RUNNING', 'DONE', 'FAILED'))
);

CREATE INDEX report_job_requester_status_idx ON platform.report_job (requested_by, status);

CREATE TABLE platform.search_index_state (
    index_name      varchar(64)    PRIMARY KEY,
    last_event_at   timestamptz,
    last_reindex_at timestamptz
);

-- Nguồn sự thật của chỉ mục OpenSearch: dựng lại mọi chỉ mục từ bảng này (R16).
CREATE TABLE platform.search_document (
    id              uuid           PRIMARY KEY,
    doc_type        varchar(16)    NOT NULL,
    branch_id       uuid,
    partner_id      uuid,
    currency        varchar(3),
    no              varchar(64),
    title           varchar(255)   NOT NULL,
    body            varchar(2000),
    status          varchar(64),
    updated_at      timestamptz    NOT NULL,
    CONSTRAINT search_document_type_chk CHECK (doc_type IN ('order', 'document', 'partner'))
);

CREATE INDEX search_document_type_idx    ON platform.search_document (doc_type, status);
CREATE INDEX search_document_branch_idx  ON platform.search_document (branch_id);
CREATE INDEX search_document_partner_idx ON platform.search_document (partner_id);

-- Quyền cho vai trò ứng dụng (khớp DB_USERNAME mặc định), chỉ khi vai trò đã tồn tại.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_platform') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON platform.notification,
            platform.notification_preference, platform.report_job, platform.search_index_state,
            platform.search_document, platform.notification_recipient, platform.document_context TO xnk_platform;
    END IF;
END
$$;
