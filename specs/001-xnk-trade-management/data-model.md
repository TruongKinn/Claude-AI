# Data Model: Hệ thống quản lý xuất nhập khẩu đa chi nhánh (XNK)

**Feature**: `001-xnk-trade-management` | **Date**: 2026-12-17 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

Mô hình dữ liệu theo từng service (mỗi service một schema PostgreSQL, chỉ ghi vào schema của mình). Các thực thể ở mục *Key Entities* của spec được ánh xạ như sau. Kiểu cột: `uuid` khóa chính (UUIDv7), `NUMERIC(19,4)` số tiền, `NUMERIC(19,8)` tỷ giá, `timestamptz` thời điểm (UTC), `date` ngày nghiệp vụ (múi giờ `Asia/Ho_Chi_Minh`).

## 0. Quy ước chung

- Mọi bảng nghiệp vụ có: `id`, `created_at`, `created_by`, `updated_at`, `updated_by`, `version` (khóa lạc quan).
- Bảng mang dữ liệu phạm vi có sẵn `branch_id` và/hoặc `partner_id` và/hoặc `currency` để lọc theo `AccessContext` (R8). Các cột này được sao chép (không khóa ngoại) từ thực thể cha khi tạo.
- Tham chiếu sang schema khác chỉ là `uuid` thường, **không có khóa ngoại** liên schema. Tính đúng đắn được bảo đảm bằng nghiệp vụ và sự kiện.
- Mỗi service có thêm các bảng hạ tầng dùng chung từ `xnk-common`:

| Bảng | Mục đích |
|------|----------|
| `outbox_event` | `id`, `topic`, `key`, `event_type`, `payload jsonb`, `created_at`, `published_at` (R10) |
| `processed_event` | `consumer`, `event_id`, `processed_at`; khóa chính `(consumer, event_id)` cho consumer idempotent |
| `idempotency_key` | `key`, `user_id`, `request_hash`, `response jsonb`, `expires_at` (R17) |
| `shedlock` | khóa cho job theo lịch (R21) |
| Bảng Spring Batch | `BATCH_*` do framework quản lý |

- Tiền: mọi cột số tiền đi cùng cột `currency char(3)` (ISO 4217). Không bao giờ lưu số tiền mà thiếu đồng tiền.
- Xóa: không xóa cứng dữ liệu nghiệp vụ; dùng `status` hoặc `deleted_at`. Dữ liệu cá nhân của đối tác được ẩn (anonymize) thay vì xóa khi có chứng từ đã ghi sổ (FR-033).

## 1. master-service (schema `master`)

### Thực thể

| Thực thể | Trường chính | Ghi chú và ràng buộc |
|----------|--------------|----------------------|
| `user_account` | `keycloak_sub` (duy nhất), `realm` (`INTERNAL`/`PARTNER`), `email`, `full_name`, `locale`, `status` (`ACTIVE`/`DISABLED`), `partner_id` | `partner_id` bắt buộc khi `realm = PARTNER`, rỗng khi `INTERNAL`. Không lưu mật khẩu (FR-001) |
| `role` | `code` (duy nhất), `name`, `realm` | Ví dụ `GIAM_DOC_XNK`, `NV_KINH_DOANH` (xem [permissions.md](./contracts/permissions.md)) |
| `permission` | `code` (duy nhất), `description` | Ví dụ `order:create`, `document:approve` |
| `role_permission` | `role_id`, `permission_id` | Khóa chính ghép |
| `user_role` | `user_id`, `role_id` | Khóa chính ghép |
| `user_scope` | `user_id`, `scope_type` (`BRANCH`/`PARTNER`/`CURRENCY`), `scope_value`, `valid_from`, `valid_to` | Duy nhất `(user_id, scope_type, scope_value)`. Người dùng không có dòng nào của một loại phạm vi nghĩa là **không được truy cập loại đó** (mặc định từ chối), trừ vai trò được đánh dấu "toàn cục" |
| `user_limit` | `user_id`, `currency`, `max_contract_value` | Ngưỡng giá trị hợp đồng người dùng được lập (FR-003) |
| `approval_threshold` | `currency`, `amount`, `effective_from` | Hợp đồng vượt ngưỡng cần Giám đốc XNK duyệt (FR-007) |
| `branch` | `code` (duy nhất), `name`, `timezone`, `status` | Đơn vị tổ chức, sở hữu kho |
| `partner` | `code` (duy nhất), `name`, `country`, `type` (`SUPPLIER`/`CUSTOMER`/`BOTH`), `address`, `default_currency`, `tax_no_enc`, `bank_account_enc`, `status`, `anonymized_at` | `tax_no_enc` và `bank_account_enc` mã hóa mức cột (FR-032) |
| `partner_contact` | `partner_id`, `name`, `email`, `phone` | Dữ liệu cá nhân, ẩn khi có yêu cầu xóa |
| `currency` | `code` (khóa chính), `name`, `scale` | `scale` là số chữ số thập phân khi làm tròn (VND 0, USD 2) |
| `hs_code` | `code` (duy nhất), `description` | Phân loại hải quan |
| `product` | `sku` (duy nhất), `name`, `unit`, `hs_code`, `status` | |
| `tax_rate` | `hs_code`, `tax_type` (`IMPORT_DUTY`/`VAT`), `rate NUMERIC(9,6)`, `effective_from`, `effective_to` | Ràng buộc loại trừ khoảng ngày trên `(hs_code, tax_type)` để không chồng lấn (R14); `rate` từ 0 đến 1 |

### Quan hệ

`user_account` 1–N `user_role` N–1 `role` N–N `permission`; `user_account` 1–N `user_scope`; `partner` 1–N `partner_contact`; `partner` 1–N `user_account` (tài khoản cổng); `hs_code` 1–N `product`, 1–N `tax_rate`.

### Quy tắc kiểm tra

- Người dùng thuộc realm `PARTNER` chỉ được gán role `DOI_TAC` và chỉ có phạm vi `PARTNER` bằng đúng `partner_id` của mình.
- `tax_rate.effective_to` rỗng nghĩa là còn hiệu lực; không cho hai khoảng của cùng `(hs_code, tax_type)` giao nhau.
- Đổi `user_role` hoặc `user_scope` phát `user.scope_changed` để xóa cache ở các service.

## 2. trade-service (schema `trade`)

| Thực thể | Trường chính | Ghi chú và ràng buộc |
|----------|--------------|----------------------|
| `contract` | `no` (duy nhất), `partner_id`, `branch_id`, `direction` (`IMPORT`/`EXPORT`), `incoterm`, `incoterm_place`, `currency`, `total_value NUMERIC(19,4)`, `signed_date`, `valid_from`, `valid_to`, `status`, `submitted_by`, `approved_by`, `reject_reason` | `incoterm` thuộc danh sách Incoterms hiện hành; `total_value > 0`; `valid_to >= valid_from` |
| `contract_approval` | `contract_id`, `required_role` (`GIAM_DOC_XNK` hoặc rỗng), `threshold_snapshot`, `decided_by`, `decision`, `decided_at` | Lưu ngưỡng tại thời điểm nộp để kết quả không đổi khi ngưỡng đổi sau |
| `trade_order` | `no` (duy nhất), `contract_id`, `partner_id`, `branch_id`, `direction`, `currency`, `order_date`, `total_amount`, `status` | Kế thừa `partner_id`, `branch_id`, `currency`, `direction` từ hợp đồng và **không được khác** hợp đồng |
| `order_line` | `order_id`, `line_no`, `product_id`, `product_sku`, `hs_code`, `quantity NUMERIC(19,4)`, `unit`, `unit_price NUMERIC(19,4)`, `line_total` | `quantity > 0`, `unit_price >= 0`, `line_total = quantity × unit_price` làm tròn theo `currency.scale`; `hs_code` là bản chụp lúc tạo |
| `order_import_job` | `id`, `requested_by`, `file_object_key`, `status`, `total_rows`, `ok_rows`, `error_rows`, `batch_execution_id` | Gắn với Spring Batch |
| `order_import_error` | `job_id`, `row_no`, `field`, `message` | Báo lỗi theo dòng (FR-009) |
| `ref_partner`, `ref_product`, `ref_branch` | `id`, `code`, `name`, `status` | Bản sao tối thiểu cập nhật qua sự kiện (R15) |

### Máy trạng thái hợp đồng

```text
DRAFT ──submit──▶ PENDING_APPROVAL ──approve──▶ APPROVED ──close──▶ CLOSED
  ▲                    │   │
  └──── reject ────────┘   └── (người có quyền) cancel ──▶ CANCELLED
```

- `submit`: nếu `total_value` vượt `approval_threshold` hiện hành thì `required_role = GIAM_DOC_XNK`.
- `approve`: người duyệt phải có `contract:approve` và (nếu cần) role Giám đốc XNK; người duyệt khác người nộp.
- Sửa giá trị hoặc đối tác của hợp đồng `APPROVED` đưa hợp đồng về `PENDING_APPROVAL` (trường hợp biên của spec); đơn đang có không bị hủy nhưng bị chặn duyệt mới cho tới khi hợp đồng duyệt lại.

### Máy trạng thái đơn hàng

```text
DRAFT ──submit──▶ SUBMITTED ──approve──▶ APPROVED ──▶ IN_FULFILLMENT ──▶ COMPLETED
                      │                      │
                      └── reject ──▶ REJECTED └── cancel ──▶ CANCELLED
```

- `IN_FULFILLMENT` và `COMPLETED` do trade-service tự chuyển khi nhận `shipment.status_changed`.
- Chỉ tạo được đơn khi hợp đồng `APPROVED` và còn hiệu lực.

## 3. logistics-service (schema `logistics`)

| Thực thể | Trường chính | Ghi chú và ràng buộc |
|----------|--------------|----------------------|
| `document` | `no`, `type`, `order_id`, `shipment_id`, `partner_id`, `branch_id`, `status`, `created_by`, `submitted_by`, `approved_by`, `reject_reason`, `current_version` | `type` thuộc `COMMERCIAL_INVOICE`, `PACKING_LIST`, `BILL_OF_LADING`, `AIR_WAYBILL`, `CERTIFICATE_OF_ORIGIN`, `CUSTOMS_DECLARATION`. Loại cuối nằm ngoài FR-011, thêm theo mục Assumptions của spec (tờ khai lập và lưu trong hệ thống). `CHECK (approved_by IS NULL OR (approved_by <> created_by AND approved_by <> submitted_by))` (R9) |
| `document_file` | `document_id`, `version`, `object_key`, `sha256`, `size_bytes`, `content_type`, `scan_status` (`PENDING`/`CLEAN`/`INFECTED`), `uploaded_by` | `size_bytes <= 20 MB`; `content_type` thuộc PDF, XLSX, ảnh; `sha256` để phát hiện thay đổi (FR-015) |
| `document_status_history` | `document_id`, `from_status`, `to_status`, `actor_id`, `reason`, `at` | Chỉ thêm, không sửa; nguồn của dòng thời gian (FR-013) |
| `shipment` | `no`, `order_id`, `branch_id`, `partner_id`, `mode` (`SEA`/`AIR`), `carrier`, `bl_no`, `awb_no`, `etd`, `eta`, `atd`, `ata`, `status` | |
| `container` | `shipment_id`, `container_no`, `type`, `seal_no` | `container_no` duy nhất trong một lô hàng |
| `shipment_status_history` | `shipment_id`, `from_status`, `to_status`, `actor_id`, `at`, `note` | Chỉ thêm |
| `warehouse` | `branch_id`, `code`, `name`, `status` | Mỗi kho thuộc đúng một chi nhánh (FR-017) |
| `stock_movement` | `warehouse_id`, `product_id`, `shipment_id`, `type` (`IN`/`OUT`/`ADJUST`), `quantity`, `reference`, `occurred_at`, `created_by` | Chỉ thêm; `quantity <> 0` |
| `stock_balance` | `warehouse_id`, `product_id`, `quantity` | Khóa chính ghép; `CHECK (quantity >= 0)`; cập nhật cùng transaction với `stock_movement` |
| `ref_order`, `ref_product`, `ref_partner`, `ref_branch` | các trường tối thiểu cộng `partner_id`, `branch_id`, `currency`, `direction` | Bản sao qua sự kiện |

Nhật ký truy cập chứng từ **không** nằm ở đây: mỗi lượt xem, tải, sửa phát `audit.entry` loại `ACCESS` và lưu ở `platform.audit_log` (R11, R18).

### Máy trạng thái chứng từ

```text
DRAFT ──submit (file CLEAN)──▶ SUBMITTED ──approve──▶ APPROVED
  ▲                               │
  └────────── reject (reason) ────┘            APPROVED ──replace──▶ SUPERSEDED
```

- `submit` chỉ hợp lệ khi mọi `document_file` của phiên bản hiện tại có `scan_status = CLEAN`.
- Sau `reject`, người lập sửa và nộp lại; mỗi lần nộp lại tăng `current_version`, lịch sử cũ giữ nguyên.

### Máy trạng thái lô hàng

```text
PLANNED ──▶ BOOKED ──▶ IN_TRANSIT ──▶ ARRIVED ──▶ CUSTOMS_CLEARANCE ──▶ DELIVERED ──▶ CLOSED
   └─────────────────── cancel (trước IN_TRANSIT) ──▶ CANCELLED
```

- Chỉ đi tiến theo thứ tự trên; không nhảy cóc. Mỗi lần chuyển phát `shipment.status_changed`.
- Nhập kho chỉ cho lô hàng đã `ARRIVED` trở đi, và kho phải cùng chi nhánh với lô hàng.

## 4. finance-service (schema `finance`)

| Thực thể | Trường chính | Ghi chú và ràng buộc |
|----------|--------------|----------------------|
| `exchange_rate` | `currency`, `rate_date`, `rate_to_base NUMERIC(19,8)`, `base_currency` (VND), `source`, `is_carried_over`, `is_manual`, `fetched_at` | Duy nhất `(currency, rate_date, source)`; `rate_to_base > 0`; `is_carried_over` đánh dấu tỷ giá mang sang khi nguồn lỗi (R13) |
| `account_item` | `kind` (`AR`/`AP`), `partner_id`, `branch_id`, `order_id`, `currency`, `original_amount`, `outstanding_amount`, `txn_date`, `due_date`, `rate_id`, `base_amount`, `status` | `0 <= outstanding_amount <= original_amount`; `rate_id` trỏ tới tỷ giá của `txn_date` (FR-019); đơn xuất tạo `AR`, đơn nhập tạo `AP` khi đơn được duyệt |
| `payment` | `direction` (`IN`/`OUT`), `partner_id`, `branch_id`, `currency`, `amount`, `paid_at`, `method` (`MANUAL`/`RECON_FILE`), `reconciliation_file_id`, `created_by` | `amount > 0` |
| `payment_allocation` | `payment_id`, `account_item_id`, `amount`, `rate_id`, `base_amount` | Tổng phân bổ của một khoản thanh toán không vượt `payment.amount`; `rate_id` là tỷ giá ngày thanh toán |
| `reconciliation_file` | `object_key`, `sha256`, `total_rows`, `matched_rows`, `status` | |
| `revaluation_entry` | `run_date`, `account_item_id`, `old_rate_id`, `new_rate_id`, `diff_base_amount` | Mỗi lần job `ar-ap-revaluation` chạy ghi một dòng cho mỗi khoản công nợ mở (FR-023) |
| `tax_calculation` | `order_id`, `order_line_id`, `hs_code`, `tax_type`, `tax_rate_id`, `basis_amount`, `tax_amount`, `calc_date`, `stage` (`ESTIMATE`/`FINAL`), `currency`, `rate_id`, `base_tax_amount` | Lưu `tax_rate_id` để truy vết; chỉ có một dòng `FINAL` cho mỗi `(order_line_id, tax_type)` |
| `ref_order`, `ref_partner`, `ref_tax_rate` | tối thiểu | Bản sao qua sự kiện |

### Máy trạng thái khoản công nợ

```text
OPEN ──payment (một phần)──▶ PARTIAL ──payment (đủ)──▶ SETTLED
  └──────────── order cancelled ───────────▶ CANCELLED
```

### Quy tắc

- Quy đổi: `base_amount = round(amount × rate_to_base, scale của đồng tiền gốc)`; mọi quy đổi lưu `rate_id` để tái tính (SC-006).
- Chênh lệch tỷ giá khi thanh toán và khi tính lại cuối ngày ghi riêng, không sửa `original_amount`.
- Tính thuế: thuế nhập khẩu trên giá trị hàng, VAT trên (giá trị hàng cộng thuế nhập khẩu); công thức này là **giả định chuẩn** của hệ thống và đặt trong một lớp tính toán duy nhất để đổi được khi kế toán xác nhận.

## 5. platform-service (schema `platform`)

| Thực thể | Trường chính | Ghi chú và ràng buộc |
|----------|--------------|----------------------|
| `audit_log` | `id`, `occurred_at`, `kind` (`CHANGE`/`ACCESS`), `actor_id`, `actor_name`, `branch_id`, `partner_id`, `action`, `entity_type`, `entity_id`, `before jsonb`, `after jsonb`, `trace_id`, `source_event_id` | Chỉ thêm. Quyền `UPDATE`/`DELETE` bị thu hồi của vai trò ứng dụng; có trigger chặn sửa. Duy nhất `source_event_id` để consumer idempotent. Giá trị nhạy cảm đã được che trước khi ghi (FR-032). Phân vùng theo tháng khi bảng lớn |
| `notification` | `user_id`, `type`, `title`, `body`, `link`, `event_id`, `created_at`, `read_at`, `email_status` | Duy nhất `(user_id, event_id)` |
| `notification_preference` | `user_id`, `type`, `in_app`, `email` | |
| `report_job` | `requested_by`, `type`, `params jsonb`, `status` (`QUEUED`/`RUNNING`/`DONE`/`FAILED`), `object_key`, `error`, `created_at`, `finished_at` | Giới hạn số job đồng thời mỗi người dùng (FR-034) |
| `search_index_state` | `index_name`, `last_event_at`, `last_reindex_at` | Theo dõi đồng bộ OpenSearch |

Chỉ mục OpenSearch (không phải bảng): `orders`, `documents`, `partners`, mỗi tài liệu mang `branchId`, `partnerId`, `currency` để lọc theo phạm vi (R16).

## 6. Ánh xạ thực thể của spec

| Thực thể trong spec | Bảng chính |
|---------------------|-----------|
| Người dùng, Vai trò và quyền, Phạm vi | `user_account`, `role`, `permission`, `user_scope`, `user_limit` |
| Chi nhánh, Đối tác | `branch`, `partner` |
| Sản phẩm và mã HS, Biểu thuế | `product`, `hs_code`, `tax_rate` |
| Tỷ giá | `exchange_rate` |
| Hợp đồng | `contract`, `contract_approval` |
| Đơn hàng | `trade_order`, `order_line` |
| Chứng từ | `document`, `document_file`, `document_status_history` |
| Lô hàng | `shipment`, `container`, `shipment_status_history` |
| Kho và tồn kho | `warehouse`, `stock_movement`, `stock_balance` |
| Công nợ và thanh toán | `account_item`, `payment`, `payment_allocation`, `revaluation_entry` |
| Nhật ký kiểm toán | `audit_log` |
| Thông báo | `notification` |
