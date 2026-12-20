# Thiết kế: Trợ lý XNK tự duyệt đơn khi đủ điều kiện

Ngày: 2026-12-20
Trạng thái: **Đã chốt phương án mặc định (mục 11)** theo ủy quyền của người dùng. Chưa viết code, chưa lập plan triển khai. Mọi điểm ghi "mặc định an toàn" đều có thể đổi bằng cấu hình hoặc qua người chịu trách nhiệm.
Liên quan: [2026-12-20-order-draft-design.md](2026-12-20-order-draft-design.md), [2026-12-20-ai-agent-design.md](2026-12-20-ai-agent-design.md)

## 1. Mục đích

Khi một đơn hàng đã nộp (`SUBMITTED`) đáp ứng đủ mọi điều kiện kiểm tra tự động, AI (Trợ lý XNK) được phép tự duyệt đơn để không phải chờ người duyệt thủ công. Ngay sau khi AI duyệt, hệ thống thông báo cho quản lý cấp cao nhất để biết và có thể đảo ngược.

Đây là thao tác tài chính (đơn hàng xuất nhập khẩu đi vào công nợ và giao hàng), nên thiết kế đặt ba nguyên tắc:

1. **Mặc định tắt.** Tính năng chỉ bật khi người chịu trách nhiệm bật rõ ràng, và có thể tắt ngay lập tức.
2. **Đóng khi không chắc.** Bất kỳ điều kiện nào không xác minh được (lỗi mạng, thiếu dữ liệu, không có giá tham chiếu) thì đơn ở lại `SUBMITTED` và đi đường duyệt thủ công.
3. **Không nới quyền của trợ lý hiện tại.** Trợ lý chỉ đọc hiện nay không được cấp thêm quyền ghi. Quyền duyệt AI là một danh tính riêng, không dùng chung với người dùng hay với trợ lý đọc.

## 2. Phạm vi

Trong phạm vi:
- Duyệt đơn (`order.approve`) ở trạng thái `SUBMITTED` do AI thực hiện, chỉ với đơn thỏa toàn bộ điều kiện mục 4.
- Cơ chế cổng chặn (mục 5), kill switch (mục 7), audit (mục 6), thông báo (mục 8), đảo ngược (mục 9).

Ngoài phạm vi (không làm trong thiết kế này):
- AI tự nộp đơn, tự tạo hợp đồng, tự sửa đơn, tự duyệt hợp đồng. Hợp đồng luôn do người duyệt.
- AI duyệt đơn vượt ngưỡng yêu cầu Giám đốc (xem mục 4, điều kiện E).
- Thay đổi luồng duyệt thủ công hiện có.
- Duyệt hàng loạt không giới hạn: có trần số lượng đơn mỗi ngày (mục 4, điều kiện J).

## 3. Các bên và danh tính

- **AI approver (danh tính dịch vụ):** một tài khoản dịch vụ tên `svc-ai-approver`, không phải người thật. Chỉ có đúng quyền `order:auto_approve` (quyền mới, xem mục 5). Không có `order:approve` thường, không có `report:view`, không có quyền ghi khác.
- **Người chịu trách nhiệm (accountable owner):** một người thật, là Giám đốc XNK, đứng tên cấu hình tính năng và nhận trách nhiệm về các đơn AI duyệt.
- **Quản lý cấp cao nhất (người nhận thông báo):** xem câu hỏi Q2.
- **Nhân viên tạo đơn:** người đã soạn và lưu đơn ở `DRAFT`, rồi nộp.

## 4. Điều kiện "đủ thông tin" để AI được duyệt

Đơn chỉ được AI duyệt khi **tất cả** điều kiện sau đúng. Chỉ cần một điều kiện sai hoặc không kiểm tra được thì không duyệt, đơn giữ nguyên `SUBMITTED`.

| Mã | Điều kiện | Nguồn kiểm tra |
|---|---|---|
| A | Đơn đang ở `SUBMITTED`, và `version` khớp với bản AI đã đọc (chống ghi đè khi có người sửa song song) | trade-service, `OrderService` |
| B | Hợp đồng ở `APPROVED`, chưa `CLOSED`, và `validTo` không trước hôm nay (múi giờ Asia/Ho_Chi_Minh) | `ContractService`, `ContractStateMachine` |
| C | Còn hạn mức: tổng giá trị các đơn đã duyệt cộng đơn này không vượt `totalValue` của hợp đồng | cần truy vấn tổng hợp mới, xem câu hỏi Q4 |
| D | Mọi dòng hàng có đơn giá (`unitPrice`) không rỗng, nằm trong khung giá tham chiếu của sản phẩm (câu hỏi Q3) | master-service (sản phẩm), cần nguồn giá |
| E | Tổng giá trị đơn không vượt ngưỡng yêu cầu Giám đốc. Đơn cần `requiredRole` (theo `ApprovalPolicy.evaluateSubmission`) thì AI **không** duyệt | `ContractApproval`, `ApprovalPolicy` |
| F | Mọi dòng hàng cùng đồng tiền với hợp đồng | trade-service |
| G | Sản phẩm trong đơn đang `ACTIVE`; đối tác đang `ACTIVE` | master-service, `RefPartnerRepository` |
| H | Số lượng dòng và tổng tiền nằm trong giới hạn cấu hình (mặc định: tối đa 50 dòng, tổng tiền tối đa do người chịu trách nhiệm đặt, câu hỏi Q5) | cấu hình |
| I | Người nộp đơn (`submittedBy`) không phải danh tính AI, và đơn không do AI soạn (cờ `origin`, mục 5) | trade-service |
| J | Số đơn AI đã duyệt trong ngày chưa vượt trần cấu hình (mặc định 20) | bộ đếm trong DB |
| K | Kill switch đang bật cho chi nhánh của đơn (mục 7) | cấu hình |

Nếu điều kiện D không thể kiểm tra vì chưa có nguồn giá tham chiếu, tính năng **không được bật** cho đến khi câu hỏi Q3 có đáp án. Không được lấy giá mặc định của sản phẩm làm giá tham chiếu khi chưa được duyệt, vì đây là lý do đã được ghi trong thiết kế nháp đơn.

## 5. Cơ chế cổng chặn

### 5.1 Quyền riêng

- Thêm quyền mới `order:auto_approve` trong `master-service` (seed `V100__roles_permissions.sql` không sửa; thêm migration V mới theo quy tắc dự án).
- Chỉ gán `order:auto_approve` cho `svc-ai-approver`. Không gán cho vai trò nào của người dùng.
- Không dùng `report:view`, không dùng `order:approve` để AI duyệt. `report:view` là quyền đọc báo cáo, không liên quan đến duyệt.
- Trợ lý đọc hiện tại (`AssistantController` với `@RequiresPermission("report:view")`) **không** được thêm quyền này.

### 5.2 Endpoint duyệt riêng

- Thêm một endpoint mới trong trade-service, ví dụ `POST /api/trade/v1/orders/{id}/auto-approve`, với `@RequiresPermission("order:auto_approve")`. Không tái dùng endpoint `approve` hiện có để tránh lẫn lộn audit.
- Endpoint kiểm tra lại toàn bộ điều kiện mục 4 ở **phía backend**, không tin vào kết quả do mô hình (LLM) trả về. Mô hình chỉ có thể *đề xuất* duyệt; backend quyết định.
- Thực thi theo kiểu fail-closed: lỗi bất kỳ → không đổi trạng thái đơn, trả lỗi có mã rõ ràng.

### 5.3 Cổng chặn tự duyệt (self-approval gate)

- Hệ thống đã có ràng buộc DB `ck_order_no_self_approval` (`approved_by <> submitted_by`). Thiết kế giữ ràng buộc này và bổ sung kiểm tra ứng dụng để báo lỗi dễ hiểu trước khi chạm DB.
- AI không duyệt đơn có `submittedBy` là danh tính AI, hoặc đơn do AI soạn.
- Để nhận biết "đơn do AI soạn", đề xuất thêm cột `origin` (ví dụ `MANUAL`, `AI_DRAFT`) vào bảng đơn qua **migration V mới** (không sửa V1 đã commit). Form tạo đơn đặt `origin = AI_DRAFT` khi mở từ nháp của trợ lý. Đây là điểm cần xác nhận (câu hỏi Q6), vì nó đụng vào form đang có.
- Người dùng thật vẫn có thể nộp đơn do AI soạn; khi đó AI không duyệt đơn đó, đơn đi đường thủ công. Đây là tác dụng mong muốn của cổng chặn.

### 5.4 Trợ lý không tự gọi duyệt trực tiếp

- Luồng đề xuất: trợ lý (LLM) có thể gọi một tool `propose_auto_approve` chỉ để *kiểm tra và trả kết quả đánh giá*, không thực hiện duyệt.
- Việc gọi endpoint duyệt thực tế là một job nền (scheduled hoặc sự kiện `order.submitted`), chạy bằng danh tính `svc-ai-approver`, không chạy trong vòng lặp hội thoại của người dùng. Nhờ vậy một đoạn chat không thể kích hoạt duyệt.
- Lý do: vòng lặp tool-use của trợ lý (`AssistantService`) chạy bằng JWT của người dùng; không được trộn quyền duyệt vào đó.

## 6. Audit

- Mỗi lần AI duyệt (thành công hoặc từ chối) ghi một bản ghi audit bất biến (append-only), gồm: mã đơn, mã hợp đồng, người nộp, danh tính AI, thời điểm (`Instant`), kết quả, và **snapshot** từng điều kiện A–K với giá trị đã kiểm tra (đủ để giải thích sau này).
- Audit ghi qua cơ chế `@Audited` hiện có. Không tắt audit. Không ghi nội dung nhạy cảm như giá từng dòng ở log văn bản; snapshot đi vào bảng audit có quyền đọc hạn chế.
- Mọi lần kill switch bật/tắt, đổi cấu hình, đổi ngưỡng cũng được audit với người thực hiện.

## 7. Kill switch và cấu hình

- Cờ toàn cục `assistant.auto-approve.enabled`, mặc định `false`, đặt qua biến môi trường (không ghi vào `application*.yml` theo quy tắc bảo mật; giá trị thật ở kho secret/biến môi trường). Thêm biến mới thì cập nhật `.env.example`.
- Cờ theo chi nhánh trong DB, mặc định tắt. Tắt toàn cục thì mọi chi nhánh tắt ngay.
- Trần: số đơn mỗi ngày (mặc định 20), tổng tiền tối đa một đơn (do người chịu trách nhiệm đặt, Q5).
- Tắt tính năng không cần deploy lại: đọc cờ mỗi lần chạy job, hoặc qua endpoint quản trị có quyền riêng.

## 8. Thông báo quản lý

- Sau khi AI duyệt thành công, trade-service phát sự kiện `order.auto_approved` qua outbox (cơ chế `TradeEventPublisher` hiện có), kèm mã đơn, hợp đồng, tổng tiền, đồng tiền, chi nhánh, và thời điểm.
- `platform-service` `NotificationConsumer` thêm một luật cho sự kiện này, gửi đến người nhận đã cấu hình (Q2).
- Nội dung thông báo không chứa dữ liệu cá nhân thừa; chỉ mã và số liệu cần để quyết định.
- Thông báo lỗi dạng riêng: nếu AI không duyệt được vì điều kiện sai, không cần thông báo quản lý (tránh nhiễu); chỉ ghi audit. Nếu có nhiều lỗi liên tiếp (ví dụ tự động dừng do lỗi hệ thống), gửi cảnh báo cho người chịu trách nhiệm.

## 9. Xử lý lỗi và đảo ngược

### 9.1 Xử lý lỗi

- Lỗi kiểm tra điều kiện, lỗi mạng tới master-service hoặc trade-service, hoặc timeout → **không duyệt**, đơn giữ `SUBMITTED`, ghi audit với lý do, đưa vào hàng chờ duyệt thủ công.
- Đọc `version` và ghi trạng thái trong cùng giao dịch; nếu version đổi giữa chừng thì từ chối (`VERSION_CONFLICT`), không duyệt.
- Job nền có khóa (idempotency key theo mã đơn + version) để không duyệt hai lần cùng một đơn khi job chạy chồng nhau.
- Không retry vô hạn. Tối đa một lần thử lại cho lỗi mạng tạm thời, sau đó chuyển thủ công.

### 9.2 Đảo ngược

- Đơn AI đã duyệt có thể bị **hủy duyệt** bởi người có quyền (quyền riêng, ví dụ `order:auto_approve_revoke`, hoặc Giám đốc).
- Hủy duyệt là một **chuyển trạng thái bù** (compensating transition) có audit, không xóa bản ghi cũ. Cần kiểm tra máy trạng thái đơn hiện có có cho phép đi từ `APPROVED` về trạng thái trước hay không (câu hỏi Q7).
- Sự kiện `order.auto_approved` đã phát thì phát thêm `order.auto_approval_revoked`, để các hệ thống khác (logistics, finance) biết và xử lý. Chưa rõ các consumer hiện có có xử lý được việc này không; cần kiểm tra trước khi triển khai.
- Nếu đơn đã sinh chứng từ hoặc giao hàng, đảo ngược không tự động xóa chúng; cần quy trình riêng.

## 10. Kiểm thử (khi đã có plan)

- Unit: từng điều kiện A–K, cả trường hợp đúng và sai; thiếu dữ liệu → không duyệt.
- IT: AI không duyệt đơn do chính AI nộp; không duyệt đơn cần Giám đốc; không duyệt khi kill switch tắt; không duyệt khi hợp đồng hết hạn; quyền `report:view` không đủ để gọi endpoint duyệt (403).
- IT: ràng buộc DB `ck_order_no_self_approval` vẫn bảo vệ khi ứng dụng bị bỏ qua kiểm tra.
- Kiểm thử đồng thời: hai job cùng duyệt một đơn → chỉ một lần thành công.
- Frontend: không có nút "AI duyệt" trên UI; trạng thái "AI đã duyệt" hiển thị đúng và có nút hủy duyệt chỉ cho người có quyền.
- Thủ công trên môi trường thử: bật cờ, tạo đơn đủ điều kiện, kiểm tra audit và thông báo.

## 11. Các quyết định đã chốt (mặc định của đội thiết kế)

Người dùng ủy quyền cho đội thiết kế tự chọn luồng đúng. Dưới đây là phương án đã chọn; mục nào có "mặc định an toàn" thì chọn phương án chặn hơn khi chưa rõ.

**Q1. Phạm vi ban đầu:** chỉ đơn dưới ngưỡng Giám đốc (điều kiện E), và chỉ hợp đồng còn hạn mức. Chưa mở rộng cho đơn cần Giám đốc duyệt.

**Q2. Người nhận thông báo:** vai trò `GIAM_DOC_XNK`. Gửi cho tất cả người giữ vai trò này trong chi nhánh của đơn. Không chỉ định một người cố định, để tránh phụ thuộc một cá nhân.

**Q3. Khung giá tham chiếu:** phương án (b) với mặc định an toàn. Mỗi sản phẩm có khung giá min/max do Giám đốc nhập. Sản phẩm chưa có khung thì điều kiện D sai, đơn không được AI duyệt. Không lấy giá mặc định của sản phẩm làm khung.

**Q4. Hạn mức:** tổng giá trị các đơn đã duyệt của hợp đồng không vượt `totalValue` của hợp đồng. Không tạo hạn mức công nợ riêng theo đối tác trong phạm vi này. Nếu finance-service có công nợ thật thì điều kiện C cần kiểm tra thêm ở đó, và đó là việc của bước đọc code trước khi triển khai.

**Q5. Trần tiền và số đơn:** trần tiền một đơn do Giám đốc đặt; mặc định chưa đặt thì **không tự duyệt** (fail closed). Trần số đơn mỗi ngày mặc định 20.

**Q6. Cờ `origin`:** đồng ý. Thêm cột `origin` qua migration V mới; form tạo đơn đặt `AI_DRAFT` khi mở từ nháp trợ lý. Đơn `AI_DRAFT` không bao giờ do AI duyệt.

**Q7. Đảo ngược:** cho phép hủy duyệt từ trạng thái đã duyệt bằng chuyển trạng thái bù, chỉ Giám đốc có quyền. Không xóa bản ghi cũ. Nếu máy trạng thái hiện tại không có chuyển này thì thêm mới, không sửa chuyển cũ.

**Q8. Kiểm toán:** Giám đốc lấy mẫu hàng tuần ít nhất 10% đơn AI đã duyệt, ghi kết quả vào audit. Đây là điều kiện để giữ tính năng bật.

**Q9. Phạm vi triển khai:** bật thử một chi nhánh, kill switch tắt mặc định. Đối tác mới (chưa có đơn đã duyệt thủ công nào) bị loại khỏi tự duyệt.

**Q10. Thời điểm chạy:** theo sự kiện `order.submitted` kèm job quét dự phòng mỗi 15 phút, có khóa idempotency theo mã đơn và version.

## 12. Các bước tiếp theo

Phương án đã chốt ở mục 11 là mặc định, không cần chờ người dùng trả lời từng câu. Bước tiếp theo:
1. Lập plan triển khai theo từng task, có test đi trước.
2. Trước khi viết code, đọc `master-service` (sản phẩm, giá) và `finance-service` (công nợ) để xác nhận các điểm Q3, Q4 còn đúng với code thật. Nếu không tìm thấy nguồn giá tham chiếu thì tính năng vẫn tắt, đúng theo mặc định ở Q3.
3. Triển khai ở trạng thái tắt. Chỉ bật cho một chi nhánh thử sau khi người chịu trách nhiệm đặt trần tiền (Q5) và duyệt kết quả thử.

### Kết quả kiểm tra code (2026-12-20)

- **Q3 (khung giá):** `master-service` không có trường hay bảng giá theo sản phẩm. Chỉ có danh mục sản phẩm và mã HS (`HsCode`, dữ liệu tham chiếu). Kết luận: chưa có nguồn khung giá. Phải thêm bảng khung giá mới (migration V mới) do Giám đốc nhập. Đến khi có, điều kiện D luôn sai và tính năng không duyệt đơn nào.
- **Q4 (hạn mức):** `finance-service` có sổ AR/AP (`LedgerService`, `ReceivablesDueDashboardService`) nhưng không có hạn mức tín dụng theo đối tác. Kết luận: điều kiện C dùng tổng đơn đã duyệt của hợp đồng như đã chốt ở Q4. Không dùng số liệu công nợ của finance-service cho đến khi có quyết định khác.
- Phát hiện thêm: vai trò `GIAM_DOC_XNK` đang có `order:approve` và `contract:approve` (seed `V100__roles_permissions.sql`). Đây là vai trò người duyệt thật, không phải danh tính AI.

Trạng thái hiện tại: chỉ có tài liệu thiết kế. Chưa sửa code, chưa commit, chưa push.

## 12. Khác biệt khi triển khai so với bản thiết kế

Các điểm dưới đây thay thế phần tương ứng ở trên.

- **Không có endpoint HTTP cho AI duyệt.** Job `AiAutoApprovalJob` gọi `AiAutoApprovalService` ngay trong tiến trình với định danh cố định (`xnk.ai-approval.approver-id`). AI không có role hay permission nào ở master-service; bề mặt tấn công nhỏ hơn.
- **Quét định kỳ thay cho sự kiện.** Job quét đơn SUBMITTED mỗi 60 giây (`sweep-interval-ms`), không lắng nghe `order.submitted`. Đơn đã bị bỏ qua ở cùng phiên bản trong 15 phút gần nhất không được xét lại.
- **Khung giá nằm ở trade-service** (`product_price_band`), không ở master-service. Không có khung giá cho sản phẩm thì không duyệt.
- **Điều kiện bổ sung L**: đối tác phải từng có ít nhất một đơn do người duyệt (`approval_mode = HUMAN`).
- **Hủy duyệt = hủy đơn** (`orderService.cancel`) và ghi thêm một dòng `REVOKED` vào nhật ký, vì máy trạng thái không cho APPROVED quay lại SUBMITTED.
- **Công tắc tổng** `xnk.ai-approval.enabled` (biến môi trường `XNK_AI_APPROVAL_ENABLED`), mặc định tắt. Khi tắt, job không được tạo.
- **Hợp đồng API** nằm ở `contracts/openapi/ai-approval.yaml`, tách khỏi `trade-service.yaml`. Riêng `OrderWrite.origin` (MANUAL | AI_DRAFT) được thêm vào `trade-service.yaml`.
- **Màn hình quản lý**: `/ai-tu-duyet` (fe-noibo), quyền xem `ai_approval:read`, sửa và hủy duyệt `ai_approval:manage`.

### Kết quả kiểm tra (2026-12-20)

- trade-service: `AutoApprovalEvaluatorTest` 15 và `AiAutoApprovalIT` 15 đều đạt.
- xnk-common: 34 test đạt. master-service: 103 test, 4 lỗi ở `MasterAuthorizationMatrixIT` (`getOtpSecurity` chưa có request dựng sẵn), không liên quan tính năng này.
- trade-service toàn bộ: lỗi duy nhất ở `TradeAuthorizationMatrixIT` (thiếu fixture cho `getOrdersByStatus`), có sẵn từ trước.
- platform-service: `NotificationTemplatesTest` đạt. Các IT của platform lỗi do `AssistantHistoryService` thiếu bean `ObjectMapper` (code trợ lý chưa commit).
- Frontend: `ng build fe-noibo` đạt, `check-i18n` đạt, 320/321 unit test đạt (1 lỗi: khóa dịch của cổng đối tác, không liên quan).
