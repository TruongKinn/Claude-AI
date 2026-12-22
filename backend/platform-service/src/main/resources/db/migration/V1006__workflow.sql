-- Quy trình xuyên chi nhánh có SLA (docs/superpowers/specs/2026-12-22-workflow-sla-design.md).
CREATE TABLE platform.workflow_definition (
    id           uuid         PRIMARY KEY,
    wf_key       varchar(64)  NOT NULL,
    version      integer,
    status       varchar(12)  NOT NULL CHECK (status IN ('DRAFT', 'PUBLISHED')),
    body         jsonb        NOT NULL,
    created_by   uuid         NOT NULL,
    created_at   timestamptz  NOT NULL,
    published_at timestamptz,
    CONSTRAINT workflow_definition_version_uk UNIQUE (wf_key, version)
);

CREATE TABLE platform.workflow_instance (
    id            uuid        PRIMARY KEY,
    definition_id uuid        NOT NULL REFERENCES platform.workflow_definition (id),
    order_id      uuid        NOT NULL UNIQUE,
    order_no      varchar(50),
    branch_id     uuid        NOT NULL,
    status        varchar(12) NOT NULL CHECK (status IN ('ACTIVE', 'COMPLETED', 'CANCELLED')),
    branches      jsonb       NOT NULL,
    created_at    timestamptz NOT NULL
);
CREATE INDEX workflow_instance_definition_idx ON platform.workflow_instance (definition_id);

CREATE TABLE platform.workflow_node (
    instance_id    uuid        NOT NULL REFERENCES platform.workflow_instance (id) ON DELETE CASCADE,
    node_id        varchar(40) NOT NULL,
    status         varchar(12) NOT NULL,
    ready_at       timestamptz,
    done_at        timestamptz,
    event_seen_at  timestamptz,
    due_at         timestamptz,
    paused_at      timestamptz,
    paused_seconds bigint      NOT NULL DEFAULT 0,
    warned_at      timestamptz,
    overdue_at     timestamptz,
    PRIMARY KEY (instance_id, node_id)
);
CREATE INDEX workflow_node_due_idx ON platform.workflow_node (due_at) WHERE status = 'READY';

CREATE TABLE platform.workflow_history (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    instance_id uuid        NOT NULL REFERENCES platform.workflow_instance (id) ON DELETE CASCADE,
    node_id     varchar(40) NOT NULL,
    status      varchar(12) NOT NULL,
    actor       uuid,
    reason      varchar(500),
    at          timestamptz NOT NULL
);
CREATE INDEX workflow_history_instance_idx ON platform.workflow_history (instance_id, id);

CREATE TABLE platform.business_calendar (
    country    char(2)     PRIMARY KEY,
    open_time  time        NOT NULL,
    close_time time        NOT NULL,
    workdays   varchar(20) NOT NULL
);

CREATE TABLE platform.holiday (
    country char(2) NOT NULL,
    day     date    NOT NULL,
    PRIMARY KEY (country, day)
);
