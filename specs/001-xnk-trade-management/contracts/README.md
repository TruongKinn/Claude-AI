# Contracts: XNK

**Feature**: `001-xnk-trade-management` | **Plan**: [../plan.md](../plan.md) | **Data model**: [../data-model.md](../data-model.md)

Hợp đồng giao tiếp là nguồn chân lý cho backend, frontend và test. Viết trước, code sau (contract-first).

| Tệp | Nội dung |
|-----|----------|
| [api-conventions.md](./api-conventions.md) | Quy ước chung của mọi REST API: đường dẫn, lỗi, phân trang, idempotency, rate limit, xác thực |
| [permissions.md](./permissions.md) | Danh mục permission, role và ma trận role × permission, quy tắc phạm vi. Nguồn sinh test phân quyền |
| [events.md](./events.md) | Phong bì và danh mục sự kiện Kafka, người phát và người tiêu thụ, kênh WebSocket |
| [openapi/common.yaml](./openapi/common.yaml) | Thành phần dùng chung: lỗi, phân trang, tham số, bảo mật |
| [openapi/master-service.yaml](./openapi/master-service.yaml) | `master-service`: người dùng, vai trò, chi nhánh, đối tác, sản phẩm, biểu thuế |
| [openapi/trade-service.yaml](./openapi/trade-service.yaml) | `trade-service`: hợp đồng, đơn hàng, nhập hàng loạt |
| [openapi/logistics-service.yaml](./openapi/logistics-service.yaml) | `logistics-service`: chứng từ, lô hàng, kho |
| [openapi/finance-service.yaml](./openapi/finance-service.yaml) | `finance-service`: tỷ giá, công nợ, thanh toán, thuế |
| [openapi/platform-service.yaml](./openapi/platform-service.yaml) | `platform-service`: thông báo, kiểm toán, tìm kiếm, báo cáo |

## Định tuyến ngoài

| Tiền tố | Service | Ghi chú |
|---------|---------|---------|
| `/api/master/v1` | `master-service` | |
| `/api/trade/v1` | `trade-service` | |
| `/api/logistics/v1` | `logistics-service` | |
| `/api/finance/v1` | `finance-service` | |
| `/api/platform/v1` | `platform-service` | Gồm cả điểm kết nối WebSocket `/api/platform/v1/ws` |
| `/internal/...` | từng service | **Không** mở ra ngoài Nginx; chỉ gọi giữa các service trong mạng nội bộ |

`fe-noibo` và `fe-doitac` gọi cùng các endpoint này. Cổng đối tác **không có endpoint riêng**: tài khoản đối tác chỉ có quyền và phạm vi `PARTNER` của mình nên cùng một endpoint trả về dữ liệu đã được giới hạn (FR-025). Việc này tránh nhân đôi hợp đồng API và tránh lệch quy tắc phân quyền giữa hai cổng.

## Quy tắc thay đổi

- Thay đổi tương thích (thêm trường tùy chọn, thêm endpoint) cập nhật tệp OpenAPI và ghi chú trong PR.
- Thay đổi phá vỡ (đổi tên, bỏ trường, đổi nghĩa) phải tăng phiên bản đường dẫn (`/v2`) và giữ `/v1` song song cho đến khi cả hai frontend đã chuyển.
- Sự kiện: thêm trường tùy chọn được phép; đổi nghĩa hoặc bỏ trường phải tạo `eventType` mới hoặc `schemaVersion` mới.
- Client Angular trong `frontend/projects/api-client` được **sinh** từ các tệp này, không sửa tay.
