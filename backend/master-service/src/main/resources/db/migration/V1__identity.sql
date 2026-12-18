-- Danh tính và phân quyền (data-model.md mục 1; R6, R7, R8). Schema master (flyway default-schema).
-- Mọi bảng nghiệp vụ có cột kiểm toán và khóa lạc quan (data-model.md mục 0).

CREATE TABLE user_account (
    id            uuid         PRIMARY KEY,
    keycloak_sub  varchar(100) NOT NULL UNIQUE,
    realm         varchar(10)  NOT NULL CHECK (realm IN ('INTERNAL', 'PARTNER')),
    email         varchar(254) NOT NULL,
    full_name     varchar(200) NOT NULL,
    locale        varchar(5)   NOT NULL DEFAULT 'vi' CHECK (locale IN ('vi', 'en')),
    status        varchar(10)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
    partner_id    uuid,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    created_by    varchar(100) NOT NULL DEFAULT 'system',
    updated_at    timestamptz  NOT NULL DEFAULT now(),
    updated_by    varchar(100) NOT NULL DEFAULT 'system',
    version       bigint       NOT NULL DEFAULT 0,
    -- FR-002: tài khoản đối tác bắt buộc có partner_id; tài khoản nội bộ thì không có.
    CONSTRAINT ck_user_account_partner CHECK (
        (realm = 'PARTNER' AND partner_id IS NOT NULL) OR (realm = 'INTERNAL' AND partner_id IS NULL))
);

CREATE TABLE role (
    id          uuid         PRIMARY KEY,
    code        varchar(50)  NOT NULL UNIQUE,
    name        varchar(100) NOT NULL,
    realm       varchar(10)  NOT NULL CHECK (realm IN ('INTERNAL', 'PARTNER')),
    description varchar(500),
    created_at  timestamptz  NOT NULL DEFAULT now(),
    created_by  varchar(100) NOT NULL DEFAULT 'system',
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    updated_by  varchar(100) NOT NULL DEFAULT 'system',
    version     bigint       NOT NULL DEFAULT 0
);

CREATE TABLE permission (
    id          uuid         PRIMARY KEY,
    code        varchar(100) NOT NULL UNIQUE,
    description varchar(500) NOT NULL DEFAULT '',
    implicit    boolean      NOT NULL DEFAULT false, -- quyền mọi người đã đăng nhập có (notification:read)
    created_at  timestamptz  NOT NULL DEFAULT now(),
    created_by  varchar(100) NOT NULL DEFAULT 'system',
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    updated_by  varchar(100) NOT NULL DEFAULT 'system',
    version     bigint       NOT NULL DEFAULT 0
);

CREATE TABLE role_permission (
    role_id       uuid NOT NULL REFERENCES role (id),
    permission_id uuid NOT NULL REFERENCES permission (id),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_role (
    user_id uuid NOT NULL REFERENCES user_account (id),
    role_id uuid NOT NULL REFERENCES role (id),
    PRIMARY KEY (user_id, role_id)
);

-- Phạm vi (R8). Thiếu một loại phạm vi nghĩa là không được truy cập loại đó (mặc định từ chối).
CREATE TABLE user_scope (
    id          uuid         PRIMARY KEY,
    user_id     uuid         NOT NULL REFERENCES user_account (id),
    scope_type  varchar(10)  NOT NULL CHECK (scope_type IN ('BRANCH', 'PARTNER', 'CURRENCY')),
    scope_value varchar(100) NOT NULL,
    valid_from  date,
    valid_to    date,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    created_by  varchar(100) NOT NULL DEFAULT 'system',
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    updated_by  varchar(100) NOT NULL DEFAULT 'system',
    version     bigint       NOT NULL DEFAULT 0,
    CONSTRAINT uq_user_scope UNIQUE (user_id, scope_type, scope_value),
    CONSTRAINT ck_user_scope_window CHECK (valid_from IS NULL OR valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX ix_user_scope_user ON user_scope (user_id);

-- Ngưỡng giá trị hợp đồng người dùng được lập theo từng đồng tiền (FR-003).
CREATE TABLE user_limit (
    id                uuid           PRIMARY KEY,
    user_id           uuid           NOT NULL REFERENCES user_account (id),
    currency          char(3)        NOT NULL,
    max_contract_value numeric(19,4) NOT NULL CHECK (max_contract_value > 0),
    created_at        timestamptz    NOT NULL DEFAULT now(),
    created_by        varchar(100)   NOT NULL DEFAULT 'system',
    updated_at        timestamptz    NOT NULL DEFAULT now(),
    updated_by        varchar(100)   NOT NULL DEFAULT 'system',
    version           bigint         NOT NULL DEFAULT 0,
    CONSTRAINT uq_user_limit UNIQUE (user_id, currency)
);
