<!--
SYNC IMPACT REPORT (tạm thời, để con người rà soát; xóa trước khi commit)

Version change: (mẫu chưa điền) → 1.0.0
Lý do bump: phê chuẩn lần đầu. Không có phiên bản trước, nên bắt đầu ở 1.0.0.

Principles (mới, thay các placeholder PRINCIPLE_1..5):
- I. Phân quyền được thực thi ở backend
- II. Người lập và người duyệt phải tách biệt
- III. Tiền và thời gian phải chính xác và có ngày hiệu lực
- IV. Ranh giới dữ liệu giữa các service
- V. Test-first và kiểm chứng đầu cuối

Sections:
- Added: "Ràng buộc bảo mật và vận hành", "Quy trình phát triển và đánh giá"
- Removed: không có (chỉ thay các placeholder của mẫu)

Nguồn: các quyết định đã có trong specs/001-xnk-trade-management/ (spec.md FR-004, FR-012, FR-014, FR-018 đến FR-021, FR-030 đến FR-035; plan.md mục Constitution Check; research.md R6 đến R27; data-model.md).

Templates cần đồng bộ: plan-template.md (mục Constitution Check) đã phù hợp; không cần sửa template.

Deferred TODOs:
- TODO(RATIFICATION_APPROVAL): ngày 2026-12-17 là ngày lập nháp, chưa có người duyệt. Cập nhật RATIFICATION_DATE khi chủ dự án phê duyệt.
- TODO(APPROVER): chưa rõ ai có quyền phê duyệt sửa đổi constitution (chủ dự án hay một nhóm). Xem mục Governance.
- TODO(RPO_RTO): RPO 24 giờ và RTO 4 giờ là đề xuất trong spec SC-009, chưa xác nhận.
-->

# XNK Constitution

## Core Principles

### I. Phân quyền được thực thi ở backend

Quyền (permission) và phạm vi (chi nhánh, đối tác, đồng tiền, ngưỡng giá trị) MUST được kiểm tra ở backend cho mọi truy vấn và mọi thao tác ghi. Giao diện Angular chỉ ẩn hoặc khóa thao tác để cải thiện trải nghiệm, và MUST NOT được coi là lớp bảo mật.

- Mọi repository nghiệp vụ MUST nhận `AccessContext` và lọc theo phạm vi trước khi trả dữ liệu.
- Truy cập một tài nguyên ngoài phạm vi MUST trả `404` (không lộ sự tồn tại), trừ khi quy tắc nghiệp vụ yêu cầu lỗi cụ thể hơn.
- Mỗi endpoint MUST khai báo permission yêu cầu. Thiếu khai báo làm bộ kiểm tra CI thất bại.

**Lý do**: quyền và phạm vi là yêu cầu cốt lõi của hệ thống nhiều chi nhánh và đối tác (FR-004, SC-001, SC-008). Giao diện có thể bị vượt qua bằng cách gọi API trực tiếp.

### II. Người lập và người duyệt phải tách biệt

Người lập hoặc người nộp chứng từ, đơn hàng, hợp đồng MUST NOT là người duyệt cùng đối tượng đó. Quy tắc này MUST được kiểm ở tầng service và được chặn thêm bằng ràng buộc `CHECK` ở cơ sở dữ liệu.

- Một mức kiểm tra không được coi là đủ: nếu tầng service bị bỏ qua thì ràng buộc cơ sở dữ liệu vẫn chặn.
- Mọi lần duyệt, từ chối đều MUST ghi người thực hiện, lý do và thời điểm vào lịch sử trạng thái.

**Lý do**: yêu cầu kiểm soát nội bộ của nghiệp vụ ngoại thương (FR-012, SC-002). Vi phạm có thể gây thiệt hại tài chính trực tiếp.

### III. Tiền và thời gian phải chính xác và có ngày hiệu lực

- Số tiền MUST dùng kiểu số thập phân chính xác (`BigDecimal` và `NUMERIC`). Kiểu số thực dấu phẩy động MUST NOT được dùng cho tiền, tỷ giá hoặc thuế.
- Mọi tỷ giá và biểu thuế MUST có ngày hiệu lực. Giao dịch MUST quy đổi và tính thuế theo ngày giao dịch, và kết quả MUST lưu lại khóa tham chiếu (`rate_id`, `tax_rate_id`) để truy vết và tái tính.
- Biểu thuế và tỷ giá MUST NOT chồng lấn khoảng ngày cho cùng một đối tượng; ràng buộc này MUST được kiểm ở cơ sở dữ liệu.
- Thời điểm MUST lưu theo UTC. Ngày nghiệp vụ dùng múi giờ `Asia/Ho_Chi_Minh` cho tỷ giá và thuế.

**Lý do**: sai một đơn vị làm tròn hoặc sai ngày áp thuế đều gây sai số tài chính và khó đối soát (FR-018 đến FR-021, FR-035, SC-006).

### IV. Ranh giới dữ liệu giữa các service

- Mỗi service MUST chỉ ghi vào schema của chính nó. Không service nào được đọc trực tiếp schema của service khác.
- Cần dữ liệu của service khác thì MUST gọi REST nội bộ có timeout và circuit breaker, hoặc dùng bản sao tối thiểu được cập nhật qua sự kiện.
- Thay đổi trạng thái liên service MUST được phát qua Transactional Outbox, ghi cùng transaction với nghiệp vụ. Phát sự kiện trực tiếp mà không qua outbox MUST NOT được dùng.
- Mọi consumer MUST idempotent, dùng `eventId` để nhận biết xử lý trùng.

**Lý do**: giữ cho các service độc lập triển khai và lỗi không lan truyền. Outbox ngăn mất sự kiện khi lỗi xảy ra giữa chừng (research.md R10, R15).

### V. Test-first và kiểm chứng đầu cuối

- Logic phân quyền, tính thuế, quy đổi tỷ giá và máy trạng thái MUST có test viết trước và phải thất bại trước khi cài đặt.
- Mỗi cột mốc MUST kết thúc bằng một bản chạy được, có kịch bản kiểm chứng trong `quickstart.md` đạt.
- Các tiêu chí kiểm tra "không có ngoại lệ" (ví dụ SC-001, SC-002, SC-008) MUST được kiểm bằng test sinh tự động từ ma trận quyền, không viết tay từng ca.
- Test tích hợp MUST chạy với hạ tầng thật qua Testcontainers, không dùng mock cho PostgreSQL, Kafka hoặc Keycloak.

**Lý do**: các lỗi phân quyền và tài chính rất khó phát hiện bằng quan sát thủ công, và chi phí sửa sau khi phát hành cao.

## Ràng buộc bảo mật và vận hành

- Mật khẩu và MFA do Keycloak quản lý. Backend MUST NOT lưu mật khẩu người dùng.
- Bí mật (mật khẩu, khóa API, khóa mã hóa) MUST NOT nằm trong mã nguồn hoặc file cấu hình được commit. Chúng MUST đến từ biến môi trường hoặc kho bí mật.
- Dữ liệu nhạy cảm (số tài khoản ngân hàng và mã số thuế của đối tác) MUST được mã hóa ở mức cột và MUST được che khi hiển thị cho người không có quyền.
- Log và nhật ký kiểm toán MUST che các trường nhạy cảm (số tài khoản, email, số điện thoại).
- Nhật ký kiểm toán MUST chỉ thêm, không sửa, không xóa. Mọi thay đổi nghiệp vụ và mọi lượt truy cập chứng từ MUST được ghi lại.
- Tệp tải lên MUST được kiểm tra theo nội dung (không chỉ đuôi tệp), giới hạn kích thước 20 MB, và MUST được quét mã độc trước khi được chấp nhận nộp (FR-014).
- Mọi kết nối ra ngoài MUST dùng TLS.
- Phiên bản thư viện và runtime MUST là bản ổn định, được xác nhận trước khi cài đặt, và MUST được quét lỗ hổng trong CI.
- Mục tiêu RPO và RTO MUST được xác nhận trước khi triển khai sản xuất. Đề xuất hiện tại là 24 giờ và 4 giờ (TODO(RPO_RTO)).

## Quy trình phát triển và đánh giá

- Thứ tự làm việc MUST là: đặc tả (`spec.md`), kế hoạch (`plan.md`, `research.md`, `data-model.md`, `contracts/`), danh sách task (`tasks.md`), rồi mới cài đặt.
- Hợp đồng giao tiếp (OpenAPI, JSON Schema sự kiện, ma trận quyền) MUST được viết trước khi cài đặt. Client frontend MUST được sinh từ OpenAPI, không sửa tay.
- Mỗi PR MUST tham chiếu các FR hoặc task mà nó thực hiện, và MUST chứng minh bằng test rằng các ràng buộc của Principle I đến V vẫn được giữ.
- Thay đổi tương thích được phép trong `/v1`. Thay đổi phá vỡ MUST tăng phiên bản đường dẫn và giữ bản cũ song song cho đến khi cả hai frontend đã chuyển (xem `contracts/README.md`).
- Độ phức tạp vượt quá yêu cầu MUST được giải trình trong mục Complexity Tracking của `plan.md`.

## Governance

- Constitution này có hiệu lực cao hơn các quy ước khác trong repo. Nếu một tài liệu hoặc PR mâu thuẫn với constitution, constitution thắng và tài liệu đó MUST được sửa.
- Sửa đổi MUST được đề xuất bằng một PR thay đổi `.specify/memory/constitution.md`, kèm lý do và tác động lên các template và task đang có.
- Phê duyệt sửa đổi do chủ dự án thực hiện (TODO(APPROVER): xác nhận lại nếu có nhóm phê duyệt).
- Phiên bản theo semantic versioning:
  - MAJOR: xóa hoặc định nghĩa lại một nguyên tắc theo cách không tương thích.
  - MINOR: thêm nguyên tắc hoặc mục mới, hoặc mở rộng đáng kể một nguyên tắc.
  - PATCH: làm rõ diễn đạt, sửa lỗi chính tả, tinh chỉnh không đổi ý nghĩa.
- Mỗi lần lập `plan.md` MUST có mục Constitution Check đối chiếu với các Principle. Mỗi PR MUST được rà soát với cùng danh sách này.
- Hướng dẫn phát triển lúc chạy: xem `specs/<tính-năng>/plan.md` cho từng tính năng và `.specify/memory/constitution.md` cho nguyên tắc chung.

**Version**: 1.0.0 | **Ratified**: 2026-12-17 | **Last Amended**: 2026-12-17
