-- AI tự duyệt đơn hàng (docs/superpowers/specs/2026-12-20-ai-auto-approve-design.md).
-- Chỉ thêm mới: không sửa V1 đến V3 đã commit.

-- Nguồn gốc đơn và ai là người duyệt. approval_mode chỉ có giá trị khi đơn đã được duyệt.
ALTER TABLE trade_order ADD COLUMN origin varchar(20) NOT NULL DEFAULT 'MANUAL'
    CHECK (origin IN ('MANUAL', 'AI_DRAFT'));
ALTER TABLE trade_order ADD COLUMN approval_mode varchar(10)
    CHECK (approval_mode IN ('HUMAN', 'AI'));
UPDATE trade_order SET approval_mode = 'HUMAN' WHERE approved_by IS NOT NULL;

-- Cấu hình theo chi nhánh. Mặc định TẮT, không có trần tiền (không có trần thì AI không duyệt).
CREATE TABLE ai_approval_config (
    branch_id        uuid          PRIMARY KEY,
    enabled          boolean       NOT NULL DEFAULT false,
    max_order_amount numeric(19,4) CHECK (max_order_amount IS NULL OR max_order_amount > 0),
    daily_cap        integer       NOT NULL DEFAULT 20 CHECK (daily_cap >= 0 AND daily_cap <= 1000),
    updated_at       timestamptz   NOT NULL DEFAULT now(),
    updated_by       varchar(100)  NOT NULL DEFAULT 'system'
);

-- Khung giá tham chiếu theo sản phẩm và đồng tiền do Giám đốc nhập. Thiếu khung thì AI không duyệt.
CREATE TABLE product_price_band (
    product_id uuid          NOT NULL,
    currency   char(3)       NOT NULL,
    min_price  numeric(19,4) NOT NULL CHECK (min_price >= 0),
    max_price  numeric(19,4) NOT NULL,
    updated_at timestamptz   NOT NULL DEFAULT now(),
    updated_by varchar(100)  NOT NULL DEFAULT 'system',
    PRIMARY KEY (product_id, currency),
    CONSTRAINT ck_price_band_range CHECK (max_price >= min_price)
);

-- Nhật ký quyết định của AI. Chỉ thêm, không sửa, không xóa (trigger bên dưới).
-- Cột checks là mảng JSON các điều kiện đã kiểm tra; không chứa số tiền.
CREATE TABLE ai_approval_log (
    id            uuid         PRIMARY KEY,
    order_id      uuid         NOT NULL,
    order_no      varchar(30)  NOT NULL,
    order_version bigint       NOT NULL,
    branch_id     uuid         NOT NULL,
    outcome       varchar(10)  NOT NULL CHECK (outcome IN ('APPROVED', 'SKIPPED', 'REVOKED')),
    summary       varchar(500) NOT NULL,
    checks        text         NOT NULL,
    decided_by    varchar(100) NOT NULL,
    decided_at    timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX ix_ai_approval_log_branch ON ai_approval_log (branch_id, id DESC);
CREATE INDEX ix_ai_approval_log_order ON ai_approval_log (order_id, order_version, outcome, decided_at DESC);
CREATE INDEX ix_ai_approval_log_day ON ai_approval_log (branch_id, outcome, decided_at);

CREATE FUNCTION ai_approval_log_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'ai_approval_log là bảng chỉ thêm, không được sửa hoặc xóa';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ai_approval_log_append_only
    BEFORE UPDATE OR DELETE ON ai_approval_log
    FOR EACH ROW EXECUTE FUNCTION ai_approval_log_append_only();
