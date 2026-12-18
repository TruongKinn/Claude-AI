-- V2: lô hàng, container, lịch sử lô hàng, kho, movement và balance (data-model.md mục 3, FR-016, FR-017).
-- Cột phạm vi branch_id được sao chép từ thực thể cha khi tạo (data-model.md mục 0) để ScopeSpecifications lọc được.

-- Lô hàng. Trạng thái đổi qua ShipmentStateMachine; CHECK chặn giá trị lạ ngay ở cơ sở dữ liệu.
CREATE TABLE shipment (
    id           uuid         PRIMARY KEY,
    no           varchar(40)  NOT NULL UNIQUE,
    order_id     uuid         NOT NULL,
    branch_id    uuid         NOT NULL,
    partner_id   uuid         NOT NULL,
    mode         varchar(3)   NOT NULL CHECK (mode IN ('SEA', 'AIR')),
    carrier      varchar(100),
    bl_no        varchar(50),
    awb_no       varchar(50),
    etd          timestamptz,
    eta          timestamptz,
    atd          timestamptz,
    ata          timestamptz,
    status       varchar(20)  NOT NULL DEFAULT 'PLANNED'
                              CHECK (status IN ('PLANNED', 'BOOKED', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS_CLEARANCE',
                                                'DELIVERED', 'CLOSED', 'CANCELLED')),
    created_at   timestamptz  NOT NULL DEFAULT now(),
    created_by   uuid         NOT NULL,
    updated_at   timestamptz  NOT NULL DEFAULT now(),
    updated_by   uuid         NOT NULL,
    version      bigint       NOT NULL DEFAULT 0
);
CREATE INDEX ix_shipment_branch ON shipment (branch_id, created_at);
CREATE INDEX ix_shipment_order ON shipment (order_id);

-- Container. container_no duy nhất trong một lô hàng (data-model.md mục 3).
CREATE TABLE container (
    id           uuid         PRIMARY KEY,
    shipment_id  uuid         NOT NULL REFERENCES shipment (id),
    container_no varchar(20)  NOT NULL,
    type         varchar(10),
    seal_no      varchar(30),
    CONSTRAINT container_no_per_shipment_uq UNIQUE (shipment_id, container_no)
);

-- Lịch sử trạng thái lô hàng: chỉ thêm, như document_status_history (chặn sửa và xóa ở mức dữ liệu).
CREATE TABLE shipment_status_history (
    id           uuid         PRIMARY KEY,
    shipment_id  uuid         NOT NULL REFERENCES shipment (id),
    from_status  varchar(20),
    to_status    varchar(20)  NOT NULL,
    actor_id     uuid         NOT NULL,
    note         varchar(1000),
    at           timestamptz  NOT NULL
);
CREATE INDEX ix_shipment_status_history_shipment ON shipment_status_history (shipment_id, at);

-- Kho thuộc đúng một chi nhánh (FR-017).
CREATE TABLE warehouse (
    id          uuid         PRIMARY KEY,
    branch_id   uuid         NOT NULL,
    code        varchar(20)  NOT NULL,
    name        varchar(200) NOT NULL,
    status      varchar(10)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at  timestamptz  NOT NULL DEFAULT now(),
    created_by  uuid         NOT NULL,
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    updated_by  uuid         NOT NULL,
    version     bigint       NOT NULL DEFAULT 0,
    CONSTRAINT warehouse_code_per_branch_uq UNIQUE (branch_id, code)
);
CREATE INDEX ix_warehouse_branch ON warehouse (branch_id);

-- Biến động kho: chỉ thêm. IN và OUT có lượng dương; ADJUST có thể âm nhưng khác 0.
CREATE TABLE stock_movement (
    id           uuid           PRIMARY KEY,
    warehouse_id uuid           NOT NULL REFERENCES warehouse (id),
    branch_id    uuid           NOT NULL,
    product_id   uuid           NOT NULL,
    shipment_id  uuid,
    type         varchar(6)     NOT NULL CHECK (type IN ('IN', 'OUT', 'ADJUST')),
    quantity     numeric(19,4)  NOT NULL CHECK (quantity <> 0),
    reference    varchar(200),
    occurred_at  timestamptz    NOT NULL,
    created_by   uuid           NOT NULL,
    CONSTRAINT stock_movement_sign_chk CHECK ((type IN ('IN', 'OUT') AND quantity > 0) OR type = 'ADJUST'),
    CONSTRAINT stock_movement_in_shipment_chk CHECK (type <> 'IN' OR shipment_id IS NOT NULL)
);
CREATE INDEX ix_stock_movement_warehouse ON stock_movement (warehouse_id, product_id, occurred_at);

-- Tồn kho theo kho và sản phẩm. CHECK (quantity >= 0) là lớp chặn cuối; service dùng UPDATE có điều kiện (FR-017).
CREATE TABLE stock_balance (
    warehouse_id uuid           NOT NULL REFERENCES warehouse (id),
    product_id   uuid           NOT NULL,
    branch_id    uuid           NOT NULL,
    quantity     numeric(19,4)  NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    updated_at   timestamptz    NOT NULL DEFAULT now(),
    PRIMARY KEY (warehouse_id, product_id)
);
CREATE INDEX ix_stock_balance_branch ON stock_balance (branch_id);

-- Hàm chặn sửa và xóa dùng chung cho các bảng chỉ thêm của V2.
CREATE OR REPLACE FUNCTION logistics.append_only_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'bảng % là chỉ thêm: % bị chặn', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER shipment_status_history_no_update
    BEFORE UPDATE ON logistics.shipment_status_history
    FOR EACH ROW EXECUTE FUNCTION logistics.append_only_block_mutation();

CREATE TRIGGER shipment_status_history_no_delete
    BEFORE DELETE ON logistics.shipment_status_history
    FOR EACH ROW EXECUTE FUNCTION logistics.append_only_block_mutation();

CREATE TRIGGER shipment_status_history_no_truncate
    BEFORE TRUNCATE ON logistics.shipment_status_history
    FOR EACH STATEMENT EXECUTE FUNCTION logistics.append_only_block_mutation();

CREATE TRIGGER stock_movement_no_update
    BEFORE UPDATE ON logistics.stock_movement
    FOR EACH ROW EXECUTE FUNCTION logistics.append_only_block_mutation();

CREATE TRIGGER stock_movement_no_delete
    BEFORE DELETE ON logistics.stock_movement
    FOR EACH ROW EXECUTE FUNCTION logistics.append_only_block_mutation();

CREATE TRIGGER stock_movement_no_truncate
    BEFORE TRUNCATE ON logistics.stock_movement
    FOR EACH STATEMENT EXECUTE FUNCTION logistics.append_only_block_mutation();

-- Thu hồi quyền sửa và xóa bảng chỉ thêm của vai trò ứng dụng (xnk_logistics), chỉ khi vai trò đã tồn tại.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xnk_logistics') THEN
        REVOKE UPDATE, DELETE, TRUNCATE ON logistics.shipment_status_history FROM xnk_logistics;
        GRANT SELECT, INSERT ON logistics.shipment_status_history TO xnk_logistics;
        REVOKE UPDATE, DELETE, TRUNCATE ON logistics.stock_movement FROM xnk_logistics;
        GRANT SELECT, INSERT ON logistics.stock_movement TO xnk_logistics;
    END IF;
END
$$;
