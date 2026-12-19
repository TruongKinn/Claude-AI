-- Lịch job có thể sửa (job_schedule) và lịch sử thay đổi (job_schedule_history). Đồng thời mở rộng job_run.
-- Lịch chạy kế tiếp không lưu: tính từ cron hiện hành khi đọc. attempt/next_run_at không cần vì job không tự thử lại.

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

ALTER TABLE job_run ADD COLUMN duration_ms bigint;
CREATE INDEX ix_job_run_job_status_started ON job_run (job_name, status, started_at DESC);
