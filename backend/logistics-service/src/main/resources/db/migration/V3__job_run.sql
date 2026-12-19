-- Lịch sử chạy job định kỳ (màn hình cấu hình job của fe-noibo). Ghi bởi JobRunService của xnk-common.
CREATE TABLE job_run (
    id              uuid         PRIMARY KEY,
    job_name        varchar(100) NOT NULL,
    trigger_type    varchar(20)  NOT NULL CHECK (trigger_type IN ('SCHEDULED', 'MANUAL')),
    status          varchar(20)  NOT NULL CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED')),
    started_at      timestamptz  NOT NULL,
    finished_at     timestamptz,
    processed_count integer,
    failed_count    integer,
    error_message   varchar(500),
    triggered_by    varchar(100)
);
CREATE INDEX ix_job_run_job_started ON job_run (job_name, started_at DESC);
CREATE INDEX ix_job_run_running ON job_run (job_name) WHERE status = 'RUNNING';
