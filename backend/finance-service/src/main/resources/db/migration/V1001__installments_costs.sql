-- Đợt thanh toán của công nợ, nhắc nợ, dòng hàng và chi phí của đơn (thiết kế sáu chức năng, F1 và F3).
-- Cột tiền là varchar(256) đã mã hóa (xem V4__encrypt_money.sql): không cộng, so sánh hay sắp xếp trong SQL.

-- 1) Mỗi đơn có thể có nhiều khoản công nợ, mỗi khoản một đợt. Dữ liệu cũ là đợt 1/1, không có mốc tính hạn.
ALTER TABLE account_item
    ADD COLUMN installment_no    integer NOT NULL DEFAULT 1 CHECK (installment_no >= 1),
    ADD COLUMN installment_count integer NOT NULL DEFAULT 1 CHECK (installment_count >= 1),
    ADD COLUMN due_trigger       varchar(12) CHECK (due_trigger IN ('ORDER_DATE', 'BL_DATE', 'ARRIVAL_DATE')),
    ADD COLUMN due_days          integer CHECK (due_days >= 0);

DROP INDEX uq_account_item_order_kind;
CREATE UNIQUE INDEX uq_account_item_order_kind_installment ON account_item (order_id, kind, installment_no)
    WHERE order_id IS NOT NULL;
-- Job nhắc nợ tìm khoản đang mở theo hạn.
CREATE INDEX ix_account_item_open_due ON account_item (due_date) WHERE status IN ('OPEN', 'PARTIAL');

-- 2) Nhắc nợ đã gửi. reference_date: ngày đến hạn (DUE_SOON, DUE_TODAY) hoặc mốc quá hạn thứ 1, 8, 15... (OVERDUE).
CREATE TABLE account_item_reminder (
    account_item_id uuid         NOT NULL REFERENCES account_item (id),
    kind            varchar(10)  NOT NULL CHECK (kind IN ('DUE_SOON', 'DUE_TODAY', 'OVERDUE')),
    reference_date  date         NOT NULL,
    sent_at         timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (account_item_id, kind, reference_date)
);

-- 3) Ngày đơn và dòng hàng. Đơn cũ lấy ngày từ công nợ (txn_date là ngày đơn); không có công nợ thì để trống.
ALTER TABLE ref_order ADD COLUMN order_date date;
UPDATE ref_order o SET order_date = i.txn_date
FROM (SELECT order_id, min(txn_date) AS txn_date FROM account_item WHERE order_id IS NOT NULL GROUP BY order_id) i
WHERE i.order_id = o.id;
CREATE INDEX ix_ref_order_branch_direction_date ON ref_order (branch_id, direction, order_date);

CREATE TABLE ref_order_line (
    id          uuid           PRIMARY KEY,
    order_id    uuid           NOT NULL REFERENCES ref_order (id),
    line_no     integer        NOT NULL CHECK (line_no >= 1),
    product_id  uuid           NOT NULL,
    hs_code     varchar(20),
    quantity    numeric(19,4)  NOT NULL,
    line_total  varchar(256)   NOT NULL,
    CONSTRAINT uq_ref_order_line_no UNIQUE (order_id, line_no)
);
CREATE INDEX ix_ref_order_line_product ON ref_order_line (product_id);

-- 4) Chi phí của đơn. Không sửa số tiền; chỉ hủy kèm lý do.
CREATE TABLE order_cost (
    id           uuid           PRIMARY KEY,
    order_id     uuid           NOT NULL REFERENCES ref_order (id),
    cost_type    varchar(12)    NOT NULL CHECK (cost_type IN
                     ('FREIGHT', 'INSURANCE', 'PORT', 'CUSTOMS_FEE', 'TRUCKING', 'STORAGE', 'OTHER')),
    currency     char(3)        NOT NULL,
    amount       varchar(256)   NOT NULL,
    base_amount  varchar(256)   NOT NULL,
    rate_id      uuid,
    cost_date    date           NOT NULL,
    note         varchar(500),
    voided       boolean        NOT NULL DEFAULT false,
    void_reason  varchar(1000),
    created_at   timestamptz    NOT NULL DEFAULT now(),
    created_by   uuid,
    updated_at   timestamptz    NOT NULL DEFAULT now(),
    updated_by   uuid,
    version      bigint         NOT NULL DEFAULT 0,
    CONSTRAINT ck_order_cost_void_reason CHECK (NOT voided OR void_reason IS NOT NULL)
);
CREATE INDEX ix_order_cost_order ON order_cost (order_id, created_at);
