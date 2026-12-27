-- Quyền cho L/C và thao tác của đối tác (docs/superpowers/specs/2026-12-26-six-features-design.md).
-- Idempotent. Không sửa V100, V1001 đã commit. Ma trận nguồn: contracts/permissions.md mục 3.
INSERT INTO permission (id, code, description, implicit, created_by, updated_by) VALUES
  ('5c1f0a3e-7a52-4c3b-9d0e-1b6a2f4e8c03', 'lc:read', 'Xem thư tín dụng của hợp đồng', false, 'seed', 'seed'),
  ('5c1f0a3e-7a52-4c3b-9d0e-1b6a2f4e8c04', 'lc:manage',
   'Tạo, sửa, chuyển trạng thái thư tín dụng', false, 'seed', 'seed'),
  ('5c1f0a3e-7a52-4c3b-9d0e-1b6a2f4e8c05', 'order:confirm', 'Đối tác xác nhận đơn của mình', false, 'seed', 'seed'),
  ('5c1f0a3e-7a52-4c3b-9d0e-1b6a2f4e8c06', 'document:partner_submit',
   'Đối tác tạo và nộp chứng từ do phía mình lập', false, 'seed', 'seed')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
  SELECT r.id, p.id FROM (VALUES
    ('GIAM_DOC_XNK', 'lc:read'),
    ('NV_KINH_DOANH', 'lc:read'),
    ('NV_CHUNG_TU', 'lc:read'),
    ('NV_CHUNG_TU', 'lc:manage'),
    ('KE_TOAN', 'lc:read'),
    ('KE_TOAN', 'lc:manage'),
    ('DOI_TAC', 'order:confirm'),
    ('DOI_TAC', 'document:partner_submit')
  ) AS m(role_code, perm_code)
  JOIN role r ON r.code = m.role_code
  JOIN permission p ON p.code = m.perm_code
ON CONFLICT DO NOTHING;
