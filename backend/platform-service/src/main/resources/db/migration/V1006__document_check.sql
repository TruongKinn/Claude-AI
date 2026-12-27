-- V1006: kết quả AI đối chiếu chứng từ với đơn hàng (docs/superpowers/specs/2026-12-26-six-features-design.md, F5).
-- Chỉ thêm, chỉ để tham khảo. document_id và order_id thuộc schema service khác nên không có khóa ngoại.
-- payload_enc: JSON (dữ liệu trích, phát hiện) mã hóa bằng khóa trong crypto_key vì chứa giá thương mại.

CREATE TABLE platform.document_check (
    id                uuid          PRIMARY KEY,
    document_id       uuid          NOT NULL,
    document_version  integer       NOT NULL,
    document_type     varchar(32)   NOT NULL,
    order_id          uuid          NOT NULL,
    result            varchar(16)   NOT NULL,
    provider          varchar(32)   NOT NULL,
    model             varchar(128)  NOT NULL,
    payload_enc       text          NOT NULL,
    created_by        uuid          NOT NULL,
    created_at        timestamptz   NOT NULL,
    CONSTRAINT document_check_type_chk CHECK (document_type IN ('COMMERCIAL_INVOICE', 'PACKING_LIST')),
    CONSTRAINT document_check_result_chk CHECK (result IN ('MATCHED', 'MISMATCHED', 'INCONCLUSIVE'))
);

-- Lịch sử của một chứng từ, mới nhất trước.
CREATE INDEX document_check_document_idx ON platform.document_check (document_id, created_at DESC);
-- Lần đối chiếu mới nhất với loại chứng từ còn lại của cùng đơn.
CREATE INDEX document_check_order_idx ON platform.document_check (order_id, document_type, created_at DESC);
