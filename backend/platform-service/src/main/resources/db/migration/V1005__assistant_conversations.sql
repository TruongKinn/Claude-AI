-- V1005: lịch sử hội thoại của Trợ lý XNK, lưu vô thời hạn cho từng người dùng nội bộ.
-- Thẻ nháp đơn hàng (nếu có) lưu dạng JSON cùng tin nhắn; nháp không phải đơn hàng thật.

CREATE TABLE platform.assistant_conversation (
    id              uuid           PRIMARY KEY,
    owner_user_id   uuid           NOT NULL,
    title           varchar(200)   NOT NULL,
    created_at      timestamptz    NOT NULL,
    updated_at      timestamptz    NOT NULL
);

-- Danh sách của người dùng, mới nhất lên trước.
CREATE INDEX assistant_conversation_owner_idx ON platform.assistant_conversation (owner_user_id, updated_at DESC);

CREATE TABLE platform.assistant_message (
    id              uuid           PRIMARY KEY,
    conversation_id uuid           NOT NULL REFERENCES platform.assistant_conversation (id) ON DELETE CASCADE,
    seq             integer        NOT NULL,
    role            varchar(16)    NOT NULL,
    content         text           NOT NULL,
    provider        varchar(32),
    draft           jsonb,
    created_at      timestamptz    NOT NULL,
    CONSTRAINT assistant_message_role_chk CHECK (role IN ('user', 'assistant')),
    CONSTRAINT assistant_message_seq_uk UNIQUE (conversation_id, seq)
);
