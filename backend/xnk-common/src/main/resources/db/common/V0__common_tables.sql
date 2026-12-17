-- Bảng hạ tầng dùng chung cho mọi service (data-model.md mục 0; R10, R17, R21).
-- Mỗi service áp dụng migration này vào schema của mình qua spring.flyway.locations.

-- Transactional outbox (R10): ghi cùng transaction với nghiệp vụ, relay đẩy lên Kafka.
CREATE TABLE outbox_event (
    id           uuid PRIMARY KEY,
    seq          bigint       GENERATED ALWAYS AS IDENTITY UNIQUE, -- thứ tự ghi, dùng để giữ thứ tự gửi
    topic        varchar(200) NOT NULL,
    key          varchar(100) NOT NULL,          -- aggregateId: khóa phân vùng Kafka
    event_type   varchar(100) NOT NULL,
    payload      jsonb        NOT NULL,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    published_at timestamptz
);
CREATE INDEX ix_outbox_event_unpublished ON outbox_event (seq) WHERE published_at IS NULL;

-- Consumer idempotent (contracts/events.md mục 5): khóa chính ghép (consumer, event_id).
CREATE TABLE processed_event (
    consumer     varchar(100) NOT NULL,
    event_id     uuid         NOT NULL,
    processed_at timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (consumer, event_id)
);

-- Idempotency-Key (R17, api-conventions mục 5): TTL 24 giờ.
CREATE TABLE idempotency_key (
    user_id      varchar(100) NOT NULL,
    key          varchar(100) NOT NULL,
    request_hash varchar(64)  NOT NULL,
    response     jsonb,                          -- null khi đang xử lý
    created_at   timestamptz  NOT NULL DEFAULT now(),
    expires_at   timestamptz  NOT NULL,
    PRIMARY KEY (user_id, key)
);
CREATE INDEX ix_idempotency_key_expires ON idempotency_key (expires_at);

-- ShedLock (R21): khóa job theo lịch, một instance chạy tại một thời điểm.
CREATE TABLE shedlock (
    name       varchar(64)  PRIMARY KEY,
    lock_until timestamp    NOT NULL,
    locked_at  timestamp    NOT NULL,
    locked_by  varchar(255) NOT NULL
);
