-- V1007: tiến độ dự án (roadmap) do agent cập nhật và quản trị viên duyệt.

CREATE TABLE platform.roadmap_item (
    code        varchar(32)   PRIMARY KEY,
    phase_no    integer       NOT NULL,
    phase_name  varchar(200)  NOT NULL,
    batch_no    integer       NOT NULL,
    batch_name  varchar(200)  NOT NULL,
    title       varchar(300)  NOT NULL,
    position    integer       NOT NULL,
    status      varchar(16)   NOT NULL DEFAULT 'TODO',
    agent       varchar(100),
    note        varchar(2000),
    updated_at  timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT roadmap_item_status_chk CHECK (status IN ('TODO', 'IN_PROGRESS', 'REVIEW', 'BLOCKED', 'DONE'))
);
