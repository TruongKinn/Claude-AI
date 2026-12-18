-- Ngưỡng giá trị hợp đồng cần Giám đốc XNK duyệt (data-model.md approval_threshold; FR-007).
-- Có ngày hiệu lực: ngưỡng đang hiệu lực là dòng có effective_from muộn nhất không vượt ngày nghiệp vụ.
-- Ràng buộc duy nhất (currency, effective_from) giúp PUT là upsert theo cặp đồng tiền và ngày hiệu lực.

CREATE TABLE approval_threshold (
    id             uuid          PRIMARY KEY,
    currency       char(3)       NOT NULL REFERENCES currency (code),
    amount         numeric(19,4) NOT NULL CHECK (amount > 0),
    effective_from date          NOT NULL,
    created_at     timestamptz   NOT NULL DEFAULT now(),
    created_by     varchar(100)  NOT NULL DEFAULT 'system',
    updated_at     timestamptz   NOT NULL DEFAULT now(),
    updated_by     varchar(100)  NOT NULL DEFAULT 'system',
    version        bigint        NOT NULL DEFAULT 0,
    CONSTRAINT uq_approval_threshold_currency_from UNIQUE (currency, effective_from)
);
