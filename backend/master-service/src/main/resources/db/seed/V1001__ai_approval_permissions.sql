-- Quyền cho màn hình quản lý AI tự duyệt đơn (docs/superpowers/specs/2026-12-20-ai-auto-approve-design.md).
-- Chỉ GIAM_DOC_XNK có hai quyền này. AI không có quyền nào trong hệ thống: việc duyệt của AI chạy nội bộ ở
-- trade-service bằng danh tính dịch vụ cố định, không đăng nhập và không có role.
-- Idempotent. Không sửa V100 đã commit.
INSERT INTO permission (id, code, description, implicit, created_by, updated_by) VALUES
  ('5c1f0a3e-7a52-4c3b-9d0e-1b6a2f4e8c01', 'ai_approval:read',
   'Xem quyết định, cấu hình và khung giá của AI tự duyệt đơn', false, 'seed', 'seed'),
  ('5c1f0a3e-7a52-4c3b-9d0e-1b6a2f4e8c02', 'ai_approval:manage',
   'Bật/tắt AI tự duyệt theo chi nhánh, nhập khung giá, hủy duyệt đơn do AI duyệt', false, 'seed', 'seed')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permission (role_id, permission_id)
  SELECT r.id, p.id FROM (VALUES
    ('GIAM_DOC_XNK', 'ai_approval:read'),
    ('GIAM_DOC_XNK', 'ai_approval:manage')
  ) AS m(role_code, perm_code)
  JOIN role r ON r.code = m.role_code
  JOIN permission p ON p.code = m.perm_code
ON CONFLICT DO NOTHING;
