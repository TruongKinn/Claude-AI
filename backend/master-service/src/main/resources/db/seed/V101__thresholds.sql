-- Ngưỡng mẫu (T102): hợp đồng USD từ 100.000 cần Giám đốc XNK duyệt, hiệu lực từ 2020-01-01.
-- data-model.md chỉ nêu USD, nên chỉ USD được nạp. Đồng tiền khác thêm qua PUT /approval-thresholds.
-- Idempotent theo cặp (currency, effective_from).

INSERT INTO approval_threshold (id, currency, amount, effective_from, created_by, updated_by)
VALUES ('0196f000-0000-7000-8000-000000000101', 'USD', 100000.0000, DATE '2020-01-01', 'seed', 'seed')
ON CONFLICT (currency, effective_from) DO NOTHING;
