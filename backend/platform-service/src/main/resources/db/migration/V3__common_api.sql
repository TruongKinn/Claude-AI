-- V3: API common (gateway cho bên thứ ba): client, cấu hình API, nhật ký gọi API.
-- Xác thực bằng x-api-key hoặc Basic (username = mã client, password = khóa). Chỉ lưu SHA-256 của khóa.

CREATE TABLE platform.api_client (
    id           uuid          PRIMARY KEY,
    code         varchar(64)   NOT NULL UNIQUE,
    name         varchar(255)  NOT NULL,
    secret_hash  varchar(64)   NOT NULL UNIQUE,
    enabled      boolean       NOT NULL DEFAULT true,
    created_at   timestamptz   NOT NULL,
    rotated_at   timestamptz   NOT NULL
);

CREATE TABLE platform.api_endpoint (
    code                   varchar(64)   PRIMARY KEY,
    method                 varchar(8)    NOT NULL,
    path                   varchar(255)  NOT NULL,
    description            varchar(500),
    enabled                boolean       NOT NULL DEFAULT true,
    rate_limit_per_minute  int           NOT NULL DEFAULT 60 CHECK (rate_limit_per_minute BETWEEN 1 AND 10000),
    updated_at             timestamptz   NOT NULL
);

CREATE TABLE platform.api_call_log (
    id           bigserial     PRIMARY KEY,
    occurred_at  timestamptz   NOT NULL,
    api_code     varchar(64),
    client_code  varchar(64),
    method       varchar(8)    NOT NULL,
    path         varchar(512)  NOT NULL,
    status       int           NOT NULL,
    outcome      varchar(32)   NOT NULL,
    duration_ms  int           NOT NULL,
    remote_ip    varchar(64)
);

CREATE INDEX ix_api_call_log_api_time ON platform.api_call_log (api_code, occurred_at DESC);
CREATE INDEX ix_api_call_log_time ON platform.api_call_log (occurred_at DESC);

-- API đầu tiên được mở: chỉ để kiểm tra gateway, không có dữ liệu nghiệp vụ.
INSERT INTO platform.api_endpoint (code, method, path, description, enabled, rate_limit_per_minute, updated_at)
VALUES ('ping', 'GET', '/api/common/v1/ping', 'Kiểm tra gateway, không trả dữ liệu nghiệp vụ', true, 60, now());
