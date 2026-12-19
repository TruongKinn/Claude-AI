-- Khóa mã hóa dữ liệu tiền (AES-256-GCM, xem vn.xnk.common.crypto). Mỗi schema service có bảng riêng.
-- key_material: 'raw:<base64>' khi không có XNK_CRYPTO_KEK, 'kek:<base64>' khi khóa được bọc bằng KEK từ môi trường.
-- Không bao giờ trả key_material qua API; màn hình quản trị chỉ đọc metadata.

CREATE TABLE crypto_key (
    key_version  integer      PRIMARY KEY CHECK (key_version > 0),
    algorithm    varchar(32)  NOT NULL,
    key_material varchar(120) NOT NULL,
    status       varchar(10)  NOT NULL CHECK (status IN ('ACTIVE', 'RETIRED')),
    created_at   timestamptz  NOT NULL DEFAULT now(),
    retired_at   timestamptz,
    CONSTRAINT ck_crypto_key_retired CHECK ((status = 'ACTIVE' AND retired_at IS NULL)
                                            OR (status = 'RETIRED' AND retired_at IS NOT NULL))
);

-- Chỉ một khóa ACTIVE tại một thời điểm.
CREATE UNIQUE INDEX ux_crypto_key_active ON crypto_key (status) WHERE status = 'ACTIVE';
