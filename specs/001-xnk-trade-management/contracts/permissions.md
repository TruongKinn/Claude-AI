# Permissions: danh mục quyền, vai trò và ma trận

**Plan**: [../plan.md](../plan.md) | Spec: FR-002 đến FR-005 | Quyết định: [research.md](../research.md) R7, R8, R27

Tệp này là **nguồn** của bộ test phân quyền: mỗi dòng của ma trận sinh ra test "được phép" và các test "bị từ chối" tương ứng. Khi thêm endpoint, thêm permission ở đây trước.

## 1. Danh mục permission

| Nhóm | Permission | Ý nghĩa |
|------|-----------|---------|
| Người dùng | `user:read`, `user:manage` | Xem; tạo, sửa, gán role và phạm vi |
| Danh mục | `partner:read`, `partner:manage`, `product:read`, `product:manage`, `branch:manage` | |
| Thuế | `tax:read`, `tax:manage` | Biểu thuế có ngày hiệu lực |
| Hợp đồng | `contract:read`, `contract:create`, `contract:update`, `contract:submit`, `contract:approve` | |
| L/C | `lc:read`, `lc:manage` | Thư tín dụng của hợp đồng |
| Đơn hàng | `order:read`, `order:create`, `order:update`, `order:submit`, `order:approve`, `order:import`, `order:confirm` | `order:confirm`: đối tác xác nhận đơn của mình |
| Chứng từ | `document:read`, `document:create`, `document:update`, `document:submit`, `document:approve`, `document:download`, `document:partner_submit` | `document:partner_submit`: đối tác tạo và nộp chứng từ do phía mình lập |
| Lô hàng | `shipment:read`, `shipment:manage` | |
| Kho | `warehouse:read`, `stock:read`, `stock:move` | |
| Tài chính | `finance:view`, `payment:record`, `rate:manage`, `finance:revalue` | |
| Kiểm toán | `audit:view` | Xem nhật ký thay đổi và truy cập |
| Báo cáo | `report:view`, `report:export` | |
| AI tự duyệt | `ai_approval:read`, `ai_approval:manage` | Xem quyết định, cấu hình, khung giá của AI tự duyệt đơn; bật/tắt theo chi nhánh, nhập khung giá, hủy duyệt đơn do AI duyệt. AI không có role hay permission nào |
| Thông báo | `notification:read` | Của chính mình; mặc định mọi người dùng đã đăng nhập |

## 2. Vai trò

| Role | Realm | Mô tả |
|------|-------|-------|
| `GIAM_DOC_XNK` | internal | Giám đốc XNK: duyệt hợp đồng vượt ngưỡng, xem toàn bộ trong phạm vi |
| `NV_KINH_DOANH` | internal | Lập hợp đồng và đơn hàng |
| `NV_CHUNG_TU` | internal | Lập và nộp chứng từ |
| `LOGISTICS` | internal | Quản lý lô hàng |
| `THU_KHO` | internal | Nhập, xuất kho của chi nhánh |
| `KE_TOAN` | internal | Công nợ, thanh toán, tỷ giá, thuế |
| `HAI_QUAN_XEM` | internal | Chỉ xem chứng từ và lô hàng |
| `QUAN_TRI` | internal | **Vai trò đề xuất thêm**: quản trị người dùng, danh mục, biểu thuế. Thiết kế chưa liệt kê vai trò này; cần để có nơi gán `user:manage`. Chờ bạn xác nhận |
| `DOI_TAC` | partner | Đối tác bên ngoài: xem đơn và chứng từ của mình, xác nhận đơn, nộp chứng từ do mình lập |

## 3. Ma trận role × permission

`●` = có. Ô trống = không có. Cột là các role nội bộ viết tắt: GD = `GIAM_DOC_XNK`, KD = `NV_KINH_DOANH`, CT = `NV_CHUNG_TU`, LG = `LOGISTICS`, TK = `THU_KHO`, KT = `KE_TOAN`, HQ = `HAI_QUAN_XEM`, QT = `QUAN_TRI`, ĐT = `DOI_TAC`.

| Permission | GD | KD | CT | LG | TK | KT | HQ | QT | ĐT |
|-----------|----|----|----|----|----|----|----|----|----|
| `user:read` | ● | | | | | | | ● | |
| `user:manage` | | | | | | | | ● | |
| `partner:read` | ● | ● | ● | ● | | ● | ● | ● | |
| `partner:manage` | | | | | | | | ● | |
| `product:read` | ● | ● | ● | ● | ● | ● | ● | ● | |
| `product:manage` | | | | | | | | ● | |
| `branch:manage` | | | | | | | | ● | |
| `tax:read` | ● | ● | | | | ● | | ● | |
| `tax:manage` | | | | | | | | ● | |
| `contract:read` | ● | ● | ● | | | ● | | | |
| `contract:create` | | ● | | | | | | | |
| `contract:update` | | ● | | | | | | | |
| `contract:submit` | | ● | | | | | | | |
| `contract:approve` | ● | | | | | | | | |
| `order:read` | ● | ● | ● | ● | ● | ● | | | ● |
| `order:create` | | ● | | | | | | | |
| `order:update` | | ● | | | | | | | |
| `order:submit` | | ● | | | | | | | |
| `order:approve` | ● | | | | | | | | |
| `order:import` | | ● | | | | | | | |
| `order:confirm` | | | | | | | | | ● |
| `lc:read` | ● | ● | ● | | | ● | | | |
| `lc:manage` | | | ● | | | ● | | | |
| `document:read` | ● | ● | ● | ● | | ● | ● | | ● |
| `document:create` | | | ● | | | | | | |
| `document:update` | | | ● | | | | | | |
| `document:submit` | | | ● | | | | | | |
| `document:approve` | ● | | | ● | | | | | |
| `document:download` | ● | ● | ● | ● | | ● | ● | | ● |
| `document:partner_submit` | | | | | | | | | ● |
| `shipment:read` | ● | ● | ● | ● | ● | ● | ● | | |
| `shipment:manage` | | | | ● | | | | | |
| `warehouse:read` | ● | | | ● | ● | | | | |
| `stock:read` | ● | | | ● | ● | ● | | | |
| `stock:move` | | | | | ● | | | | |
| `finance:view` | ● | | | | | ● | | | |
| `payment:record` | | | | | | ● | | | |
| `rate:manage` | | | | | | ● | | | |
| `finance:revalue` | | | | | | ● | | | |
| `audit:view` | ● | | | | | | | ● | |
| `report:view` | ● | ● | ● | ● | ● | ● | | | |
| `report:export` | ● | | | | | ● | | | |
| `ai_approval:read` | ● | | | | | | | | |
| `ai_approval:manage` | ● | | | | | | | | |

Ghi chú:

- `document:approve` có ở `GD` và `LG`, nhưng luôn kèm quy tắc người duyệt khác người lập và người nộp (FR-012).
- Đối tác (`ĐT`) có `order:read` và `document:read`/`document:download` nhưng **chỉ trong phạm vi `PARTNER` của chính họ**. Permission ghi chỉ gồm `order:confirm` và `document:partner_submit` (chỉ với chứng từ do phía đối tác tạo).
- Ma trận trên là **đề xuất khởi điểm** suy từ tên vai trò trong thiết kế; cần bạn rà soát trước khi sinh test và dữ liệu mẫu.

## 4. Phạm vi (scope)

Phạm vi là điều kiện lọc áp **thêm** sau khi permission đã đạt. Loại phạm vi và cách áp:

| Loại | Áp lên | Hành vi khi người dùng không có dòng phạm vi loại đó |
|------|--------|------------------------------------------------------|
| `BRANCH` | `branch_id` của mọi thực thể có chi nhánh | Không thấy gì (mặc định từ chối) |
| `PARTNER` | `partner_id` | Với vai trò nội bộ không giới hạn đối tác: không lọc theo đối tác. Với `DOI_TAC`: bắt buộc bằng đúng `partner_id` của tài khoản |
| `CURRENCY` | `currency` của hợp đồng, đơn, công nợ | Không lọc theo đồng tiền |
| Ngưỡng giá trị | `user_limit.max_contract_value` theo đồng tiền | Không giới hạn nếu không có dòng |

Quy tắc kết hợp: các phạm vi **khác loại** kết hợp bằng AND; các giá trị **cùng loại** kết hợp bằng OR. Ví dụ phạm vi `BRANCH = {HN, HCM}` và `CURRENCY = {USD, EUR}` cho thấy đơn có (chi nhánh HN hoặc HCM) và (USD hoặc EUR).

Người dùng có nhiều chi nhánh chọn chi nhánh làm việc hiện tại (US1, tình huống 3); mặc định xem tất cả chi nhánh trong phạm vi, bộ lọc chi nhánh chỉ thu hẹp thêm, không bao giờ mở rộng.

## 5. Quy tắc nghiệp vụ gắn với quyền

| Quy tắc | Nguồn | Cách kiểm | Mã lỗi |
|---------|-------|-----------|--------|
| Người lập hoặc nộp không được duyệt cùng chứng từ | FR-012 | Service và `CHECK` | `SELF_APPROVAL_FORBIDDEN` (403) |
| Hợp đồng vượt ngưỡng cần `GIAM_DOC_XNK` | FR-007 | Service khi duyệt | `APPROVAL_ROLE_REQUIRED` (403) |
| Tạo hoặc sửa hợp đồng vượt `user_limit` | FR-003 | Service | `SCOPE_VALUE_LIMIT_EXCEEDED` (422) |
| Đồng tiền ngoài phạm vi | FR-003 | Service | `SCOPE_CURRENCY_DENIED` (422) |
| Đối tác ngoài phạm vi | FR-003 | Service | `SCOPE_PARTNER_DENIED` (422) |
| Truy cập dữ liệu ngoài phạm vi theo id | FR-004 | Repository | 404 |
| Đối tác truy cập tài nguyên của đối tác khác | FR-025 | Repository | 404 |
| Kho của chi nhánh khác | FR-017 | Repository | 404 |

## 6. Sinh test phân quyền

Với mỗi endpoint trong [openapi/](./openapi) khai báo `x-required-permission` và (nếu có) `x-scope`, bộ test sinh:

1. Một ca **được phép**: người dùng có permission và trong phạm vi.
2. Một ca **thiếu permission**: kỳ vọng 403.
3. Một ca **ngoài phạm vi** (chi nhánh, đối tác, đồng tiền khác): kỳ vọng 404 hoặc 422 theo bảng mục 5.
4. Với endpoint đổi trạng thái có quy tắc tách biệt: ca "cùng người lập và duyệt", kỳ vọng 403.

Tiêu chí đạt: 100% ca bị từ chối (SC-001, SC-002, SC-008).
