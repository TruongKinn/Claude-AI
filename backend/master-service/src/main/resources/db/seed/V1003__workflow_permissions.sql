-- Quyền quy trình xuyên chi nhánh: mọi vai trò nội bộ được xem tiến độ, chỉ QUAN_TRI công bố định nghĩa. Idempotent.
INSERT INTO permission (id, code, description, implicit, created_by, updated_by) VALUES
  ('7b2e1d40-9c31-4a8e-b0f2-3d5a6c7e8f01', 'workflow:read', 'Xem tiến độ quy trình', false, 'seed', 'seed'),
  ('7b2e1d40-9c31-4a8e-b0f2-3d5a6c7e8f02', 'workflow:publish', 'Khai báo, công bố quy trình và lịch làm việc', false, 'seed', 'seed')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
  SELECT r.id, p.id FROM (VALUES
    ('GIAM_DOC_XNK', 'workflow:read'),
    ('NV_KINH_DOANH', 'workflow:read'),
    ('NV_CHUNG_TU', 'workflow:read'),
    ('LOGISTICS', 'workflow:read'),
    ('THU_KHO', 'workflow:read'),
    ('KE_TOAN', 'workflow:read'),
    ('HAI_QUAN_XEM', 'workflow:read'),
    ('QUAN_TRI', 'workflow:read'),
    ('QUAN_TRI', 'workflow:publish')
  ) AS m(role_code, perm_code)
  JOIN role r ON r.code = m.role_code
  JOIN permission p ON p.code = m.perm_code
ON CONFLICT DO NOTHING;
