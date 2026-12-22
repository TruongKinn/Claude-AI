-- Sự kiện đơn/lô hàng đến trước khi lần chạy quy trình được tạo (hai topic không giữ thứ tự với nhau).
CREATE TABLE platform.workflow_pending_event (
    id          uuid        PRIMARY KEY,
    order_id    uuid        NOT NULL,
    event_type  varchar(64) NOT NULL,
    payload     jsonb       NOT NULL,
    received_at timestamptz NOT NULL
);

CREATE INDEX workflow_pending_event_order_idx ON platform.workflow_pending_event (order_id);
