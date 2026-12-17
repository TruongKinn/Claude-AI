# Feature Specification: Hệ thống quản lý xuất nhập khẩu đa chi nhánh (XNK)

**Feature Branch**: `001-xnk-trade-management`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "xem dự án XNK" (nguồn tham chiếu: `docs/superpowers/specs/2026-12-17-xnk-design.md`)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Truy cập theo vai trò và phạm vi (Priority: P1)

Nhân viên nội bộ đăng nhập và chỉ thấy, chỉ làm được những việc thuộc vai trò của mình, trong phạm vi chi nhánh, đối tác, đồng tiền và ngưỡng giá trị hợp đồng được giao. Ví dụ: nhân viên kinh doanh chi nhánh Hà Nội chỉ tạo và xem đơn của đối tác mình phụ trách, và chỉ với đồng USD và EUR.

**Why this priority**: Mọi nghiệp vụ khác đều dựa vào việc biết ai được làm gì và với dữ liệu nào. Thiếu nền tảng này, dữ liệu của chi nhánh hoặc đối tác này có thể lộ sang bên khác.

**Independent Test**: Tạo hai người dùng có vai trò và phạm vi khác nhau, cho cả hai truy cập cùng một danh sách đơn hàng và thử cùng một thao tác. Mỗi người chỉ thấy dữ liệu trong phạm vi của mình, và thao tác ngoài quyền bị từ chối.

**Acceptance Scenarios**:

1. **Given** nhân viên kinh doanh chi nhánh Hà Nội được giao đối tác A với đồng USD và EUR, **When** họ mở danh sách đơn hàng, **Then** họ chỉ thấy đơn của đối tác A thuộc chi nhánh Hà Nội bằng USD hoặc EUR.
2. **Given** cùng nhân viên đó, **When** họ cố tạo đơn bằng đồng JPY hoặc cho đối tác không được giao, **Then** hệ thống từ chối và nêu rõ lý do.
3. **Given** người dùng có nhiều chi nhánh trong phạm vi, **When** họ đổi chi nhánh làm việc, **Then** dữ liệu và thao tác hiển thị theo chi nhánh vừa chọn.
4. **Given** người dùng không có quyền duyệt, **When** họ cố thực hiện thao tác duyệt bằng cách gọi trực tiếp (không qua nút trên giao diện), **Then** hệ thống vẫn từ chối.

---

### User Story 2 - Quản lý hợp đồng và đơn hàng nhập, xuất (Priority: P1)

Nhân viên kinh doanh lập hợp đồng ngoại thương (có điều khoản Incoterms và đồng tiền giao dịch) và các đơn hàng nhập hoặc xuất gắn với hợp đồng đó. Hợp đồng vượt ngưỡng giá trị phải được Giám đốc XNK duyệt trước khi có hiệu lực.

**Why this priority**: Hợp đồng và đơn hàng là gốc của mọi giao dịch ngoại thương; chứng từ, lô hàng, kho và công nợ đều phát sinh từ đây. Riêng story này đã cho một bản dùng được để ghi nhận và theo dõi giao dịch.

**Independent Test**: Tạo hợp đồng, tạo đơn nhập và đơn xuất gắn hợp đồng, duyệt đơn, rồi xem trạng thái. Kiểm tra riêng trường hợp hợp đồng vượt ngưỡng cần Giám đốc duyệt.

**Acceptance Scenarios**:

1. **Given** nhân viên kinh doanh có quyền tạo hợp đồng, **When** họ nhập đối tác, Incoterms, đồng tiền và giá trị, **Then** hợp đồng được lưu ở trạng thái chờ duyệt.
2. **Given** hợp đồng có giá trị vượt ngưỡng, **When** người không phải Giám đốc XNK cố duyệt, **Then** hệ thống từ chối; chỉ Giám đốc XNK duyệt được.
3. **Given** hợp đồng đã được duyệt, **When** nhân viên tạo đơn nhập hoặc đơn xuất, **Then** đơn gắn vào hợp đồng và kế thừa đối tác, đồng tiền, Incoterms.
4. **Given** một đơn hàng đã tạo, **When** người có quyền duyệt đơn, **Then** đơn chuyển trạng thái đã duyệt và các bên liên quan nhận thông báo.

---

### User Story 3 - Lập và duyệt chứng từ có tách biệt người lập, người duyệt (Priority: P1)

Nhân viên chứng từ lập và nộp các chứng từ ngoại thương (hóa đơn thương mại, phiếu đóng gói, vận đơn đường biển hoặc đường hàng không, giấy chứng nhận xuất xứ) kèm tệp đính kèm. Người khác có quyền duyệt xem xét và duyệt hoặc từ chối. Người lập không được tự duyệt chứng từ của chính mình.

**Why this priority**: Chứng từ là trọng tâm kiểm soát rủi ro của ngoại thương; việc tách người lập và người duyệt là yêu cầu kiểm soát nội bộ bắt buộc.

**Independent Test**: Người A lập và nộp một chứng từ; người A thử duyệt (bị từ chối); người B duyệt (thành công). Lịch sử trạng thái thể hiện đủ các bước.

**Acceptance Scenarios**:

1. **Given** nhân viên chứng từ có quyền lập, **When** họ tạo chứng từ, đính kèm tệp và nộp, **Then** chứng từ chuyển sang chờ duyệt.
2. **Given** chứng từ do người A nộp, **When** chính người A cố duyệt, **Then** hệ thống từ chối.
3. **Given** chứng từ chờ duyệt, **When** người B có quyền duyệt từ chối kèm lý do, **Then** chứng từ trả về cho người lập, kèm lý do và dòng thời gian trạng thái.
4. **Given** chứng từ đã duyệt, **When** có người xem, tải hoặc sửa, **Then** hệ thống ghi lại ai, làm gì, lúc nào.
5. **Given** tệp đính kèm sai loại hoặc quá kích thước cho phép, **When** người dùng tải lên, **Then** hệ thống từ chối và báo lý do.

---

### User Story 4 - Theo dõi lô hàng và kho theo chi nhánh (Priority: P2)

Nhân viên logistics theo dõi lô hàng (container, vận đơn, trạng thái giao nhận) từ đơn hàng; thủ kho ghi nhận nhập, xuất, tồn kho theo từng chi nhánh.

**Why this priority**: Hoàn thiện vòng đời hàng hóa sau khi có đơn và chứng từ, nhưng bản ghi hợp đồng, đơn hàng và chứng từ đã dùng được trước khi có phần này.

**Independent Test**: Tạo lô hàng từ một đơn đã duyệt, cập nhật trạng thái qua các bước giao nhận, ghi nhận nhập kho tại một chi nhánh và kiểm tra tồn kho chi nhánh đó.

**Acceptance Scenarios**:

1. **Given** đơn hàng đã duyệt, **When** logistics tạo lô hàng với container và vận đơn, **Then** lô hàng gắn với đơn và hiển thị trạng thái hiện tại.
2. **Given** lô hàng đang vận chuyển, **When** trạng thái giao nhận thay đổi, **Then** người liên quan nhận thông báo và lịch sử trạng thái được lưu.
3. **Given** hàng về chi nhánh Hà Nội, **When** thủ kho ghi nhận nhập kho, **Then** tồn kho của chi nhánh Hà Nội tăng và tồn kho các chi nhánh khác không đổi.
4. **Given** thủ kho chi nhánh Hà Nội, **When** họ mở màn hình kho, **Then** họ không thấy hoặc không sửa được dữ liệu kho chi nhánh khác.

---

### User Story 5 - Công nợ đa tiền tệ và tính thuế (Priority: P2)

Kế toán theo dõi công nợ phải thu và phải trả theo từng đồng tiền, quy đổi theo tỷ giá của ngày giao dịch, tính thuế nhập khẩu và VAT theo biểu thuế cấu hình có ngày hiệu lực, và đối chiếu thanh toán ghi nhận thủ công hoặc qua tệp đối soát.

**Why this priority**: Giá trị tài chính của hệ thống, nhưng phụ thuộc vào hợp đồng, đơn hàng và chứng từ đã có.

**Independent Test**: Nhập tỷ giá cho hai ngày khác nhau, ghi nhận hai giao dịch ở hai ngày đó, kiểm tra quy đổi dùng đúng tỷ giá từng ngày; đổi biểu thuế có ngày hiệu lực và kiểm tra thuế tính đúng theo ngày.

**Acceptance Scenarios**:

1. **Given** tỷ giá USD hôm nay và hôm qua khác nhau, **When** ghi nhận giao dịch của từng ngày, **Then** mỗi giao dịch quy đổi theo tỷ giá của ngày giao dịch và tỷ giá được lưu lại để đối soát.
2. **Given** biểu thuế mới có ngày hiệu lực trong tương lai, **When** tính thuế cho đơn có ngày trước và sau ngày hiệu lực, **Then** mỗi đơn dùng biểu thuế đúng theo ngày.
3. **Given** công nợ còn mở, **When** kế toán ghi nhận một khoản thanh toán (thủ công hoặc từ tệp đối soát), **Then** công nợ giảm tương ứng và khoản thanh toán được đối chiếu với đơn.
4. **Given** tỷ giá thay đổi cuối ngày, **When** hệ thống tính lại công nợ theo tỷ giá mới, **Then** chênh lệch được ghi nhận và có thể truy vết.

---

### User Story 6 - Cổng đối tác nước ngoài (Priority: P2)

Nhà cung cấp hoặc khách hàng nước ngoài đăng nhập vào cổng riêng, giao diện tiếng Anh, để xem các đơn hàng và tải chứng từ liên quan đến chính họ.

**Why this priority**: Giảm trao đổi thủ công với đối tác, nhưng cần dữ liệu đơn hàng và chứng từ sẵn có.

**Independent Test**: Hai tài khoản đối tác khác nhau đăng nhập; mỗi bên chỉ thấy đơn và chứng từ của riêng mình và không truy cập được phần nội bộ.

**Acceptance Scenarios**:

1. **Given** tài khoản đối tác được liên kết với đối tác A, **When** họ đăng nhập cổng, **Then** họ chỉ thấy đơn hàng và chứng từ liên kết với đối tác A.
2. **Given** đối tác A, **When** họ cố mở đơn hoặc chứng từ của đối tác B, **Then** hệ thống từ chối, không tiết lộ sự tồn tại của dữ liệu đó.
3. **Given** đối tác đã đăng nhập, **When** họ tải một chứng từ, **Then** lượt tải được ghi nhật ký.
4. **Given** tài khoản đối tác, **When** họ cố vào chức năng nội bộ, **Then** hệ thống từ chối.

---

### User Story 7 - Nhập hàng loạt, tìm kiếm, thông báo và báo cáo (Priority: P3)

Nhân viên nhập nhiều đơn hàng cùng lúc từ tệp Excel (hệ thống kiểm tra từng dòng và báo lỗi theo dòng), tìm kiếm đơn, chứng từ, đối tác theo nhiều tiêu chí, nhận thông báo trên giao diện và qua email khi có thay đổi, và xuất báo cáo lớn ra Excel chạy nền. Giám đốc xem bảng điều khiển theo vai trò.

**Why this priority**: Tăng năng suất và khả năng quan sát; các nghiệp vụ lõi vẫn dùng được khi chưa có.

**Independent Test**: Nhập một tệp 5.000 dòng có lẫn dòng lỗi và xác nhận dòng hợp lệ được nhập, dòng lỗi được báo cụ thể; tìm một chứng từ theo từ khóa; xuất một báo cáo lớn và tải về khi hoàn tất.

**Acceptance Scenarios**:

1. **Given** tệp Excel có dòng hợp lệ và dòng lỗi, **When** người dùng nhập, **Then** các dòng hợp lệ được nhập và mỗi dòng lỗi được báo kèm lý do.
2. **Given** việc nhập bị gián đoạn giữa chừng, **When** chạy lại, **Then** hệ thống tiếp tục từ điểm dừng, không tạo trùng dữ liệu đã nhập.
3. **Given** người dùng tìm theo từ khóa và bộ lọc, **When** kết quả hiển thị, **Then** chỉ gồm dữ liệu thuộc phạm vi của người đó.
4. **Given** người dùng yêu cầu xuất báo cáo lớn, **When** việc xuất chạy nền, **Then** họ không bị chặn thao tác và được báo khi báo cáo sẵn sàng tải.
5. **Given** chứng từ đổi trạng thái, **When** thay đổi xảy ra, **Then** người liên quan nhận thông báo trên giao diện và email.

---

### Edge Cases

- Người dùng thuộc nhiều chi nhánh hoặc nhiều vai trò: quyền hiệu lực là gì khi hai phạm vi xung đột?
- Tỷ giá của một ngày chưa có (nguồn tỷ giá lỗi, ngày nghỉ): giao dịch dùng tỷ giá nào, và ai được cảnh báo?
- Biểu thuế thay đổi ngày hiệu lực khi đã có đơn tính theo biểu cũ: đơn cũ có bị tính lại không?
- Một chứng từ bị từ chối rồi nộp lại: lịch sử các lần nộp và từ chối được giữ ra sao?
- Giá trị hợp đồng được sửa sau khi duyệt khiến vượt ngưỡng: có cần duyệt lại không?
- Nhập tệp Excel có dòng trùng với đơn đã tồn tại, hoặc tệp được nhập hai lần.
- Tệp tải lên chứa mã độc, sai định dạng hoặc quá lớn.
- Người dùng gửi cùng một yêu cầu tạo đơn hai lần do lỗi mạng: không được tạo đơn trùng.
- Tài khoản đối tác bị vô hiệu hóa khi đang có đơn mở.
- Đối tác yêu cầu xóa dữ liệu cá nhân nhưng có chứng từ kế toán đã ghi sổ liên quan.
- Người dùng gửi quá nhiều yêu cầu trong thời gian ngắn hoặc đăng nhập sai nhiều lần.
- Dịch vụ tỷ giá, thông báo hoặc tìm kiếm tạm thời không khả dụng: nghiệp vụ lõi có tiếp tục được không?

## Requirements *(mandatory)*

### Functional Requirements

**Truy cập và phân quyền**

- **FR-001**: Hệ thống MUST cho phép người dùng nội bộ và đối tác đăng nhập an toàn, hỗ trợ đăng nhập một lần và xác thực đa yếu tố, và không để ứng dụng nghiệp vụ lưu mật khẩu.
- **FR-002**: Hệ thống MUST gán cho mỗi người dùng một hoặc nhiều vai trò (ví dụ: Giám đốc XNK, kinh doanh, chứng từ, logistics, thủ kho, kế toán, hải quan chỉ xem, đối tác), và mỗi vai trò gồm một tập quyền thao tác.
- **FR-003**: Hệ thống MUST giới hạn từng người dùng theo phạm vi: chi nhánh, đối tác, đồng tiền và ngưỡng giá trị hợp đồng.
- **FR-004**: Hệ thống MUST áp quyền và phạm vi cho mọi truy vấn và thao tác ở phía xử lý nghiệp vụ, không chỉ ẩn nút trên giao diện.
- **FR-005**: Giao diện MUST ẩn hoặc khóa thao tác người dùng không có quyền, như một lớp hỗ trợ trải nghiệm.

**Hợp đồng và đơn hàng**

- **FR-006**: Hệ thống MUST cho phép tạo, sửa, duyệt hợp đồng ngoại thương có đối tác, điều khoản Incoterms, đồng tiền và giá trị.
- **FR-007**: Hệ thống MUST yêu cầu Giám đốc XNK duyệt hợp đồng có giá trị vượt ngưỡng cấu hình.
- **FR-008**: Hệ thống MUST cho phép tạo, duyệt đơn hàng nhập và đơn hàng xuất gắn với hợp đồng.
- **FR-009**: Hệ thống MUST cho phép nhập đơn hàng hàng loạt từ tệp Excel, kiểm tra từng dòng, nhập các dòng hợp lệ và báo lỗi theo dòng.
- **FR-010**: Hệ thống MUST ngăn việc tạo trùng khi cùng một yêu cầu tạo mới (tạo đơn, nộp chứng từ) được gửi lặp lại.

**Chứng từ**

- **FR-011**: Hệ thống MUST cho phép lập, nộp, duyệt và từ chối các loại chứng từ: hóa đơn thương mại, phiếu đóng gói, vận đơn đường biển hoặc đường hàng không, giấy chứng nhận xuất xứ; mỗi chứng từ có thể đính kèm tệp.
- **FR-012**: Hệ thống MUST ngăn người lập hoặc người nộp chứng từ tự duyệt chính chứng từ đó.
- **FR-013**: Hệ thống MUST lưu lịch sử trạng thái của chứng từ (lập, nộp, duyệt, từ chối, lý do, người thực hiện, thời điểm) và hiển thị dưới dạng dòng thời gian.
- **FR-014**: Hệ thống MUST kiểm tra loại và kích thước tệp tải lên, từ chối tệp không hợp lệ, và quét mã độc trước khi chấp nhận tệp.
- **FR-015**: Hệ thống MUST lưu tệp chứng từ cùng mã kiểm tra toàn vẹn để phát hiện thay đổi sau khi lưu.

**Lô hàng và kho**

- **FR-016**: Hệ thống MUST cho phép tạo và theo dõi lô hàng gắn với đơn hàng, gồm container, vận đơn và trạng thái giao nhận.
- **FR-017**: Hệ thống MUST ghi nhận nhập, xuất và tồn kho theo từng chi nhánh, và chỉ cho người dùng của chi nhánh đó thao tác trên kho của chi nhánh.

**Tài chính**

- **FR-018**: Hệ thống MUST theo dõi công nợ phải thu và phải trả theo từng đồng tiền giao dịch, dùng số tiền chính xác không làm tròn sai lệch.
- **FR-019**: Hệ thống MUST quy đổi theo tỷ giá của ngày giao dịch và lưu lại tỷ giá cùng nguồn để đối soát và tính lại.
- **FR-020**: Hệ thống MUST cập nhật tỷ giá hằng ngày từ nguồn cấu hình được, và cảnh báo khi tỷ giá không được cập nhật.
- **FR-021**: Hệ thống MUST tính thuế nhập khẩu và VAT theo biểu thuế cấu hình, mỗi mục có ngày hiệu lực, và áp biểu đúng theo ngày.
- **FR-022**: Hệ thống MUST cho phép ghi nhận thanh toán thủ công hoặc từ tệp đối soát, và đối chiếu với công nợ.
- **FR-023**: Hệ thống MUST tính lại công nợ theo tỷ giá mới vào cuối ngày và ghi nhận chênh lệch có thể truy vết.

**Cổng đối tác**

- **FR-024**: Hệ thống MUST cung cấp cổng riêng cho đối tác, giao diện tiếng Anh, có tài khoản và luồng đăng nhập riêng.
- **FR-025**: Đối tác MUST chỉ xem được đơn hàng và chứng từ liên kết với tài khoản của họ, và MUST NOT truy cập được chức năng hoặc dữ liệu nội bộ.

**Tìm kiếm, thông báo, báo cáo**

- **FR-026**: Hệ thống MUST cho phép tìm kiếm toàn văn và lọc nhiều tiêu chí trên đơn hàng, chứng từ, đối tác, và kết quả luôn nằm trong phạm vi của người tìm.
- **FR-027**: Hệ thống MUST gửi thông báo trên giao diện theo thời gian thực và qua email khi các sự kiện nghiệp vụ chính xảy ra (duyệt hợp đồng, duyệt đơn, nộp hoặc duyệt hoặc từ chối chứng từ, đổi trạng thái lô hàng, nhận thanh toán, cập nhật tỷ giá).
- **FR-028**: Hệ thống MUST cho phép xuất báo cáo lớn ra Excel chạy nền mà không chặn người dùng, và báo khi hoàn tất.
- **FR-029**: Hệ thống MUST cung cấp bảng điều khiển theo vai trò (giám đốc, kinh doanh, chứng từ, kho, kế toán).

**Kiểm toán và dữ liệu cá nhân**

- **FR-030**: Hệ thống MUST ghi nhật ký kiểm toán cho mọi thay đổi nghiệp vụ: ai, thay đổi gì, giá trị trước và sau, lúc nào.
- **FR-031**: Hệ thống MUST ghi nhật ký truy cập chứng từ (xem, tải, sửa).
- **FR-032**: Hệ thống MUST che dữ liệu nhạy cảm (số tài khoản, email, số điện thoại) trong nhật ký, và bảo vệ dữ liệu nhạy cảm của đối tác (số tài khoản ngân hàng, mã số thuế).
- **FR-033**: Hệ thống MUST cho phép ẩn hoặc xóa dữ liệu cá nhân của đối tác theo yêu cầu, nhưng MUST NOT xóa chứng từ kế toán đã ghi sổ.

**Vận hành và an toàn**

- **FR-034**: Hệ thống MUST giới hạn tần suất yêu cầu theo nhóm chức năng (đăng nhập chặt nhất, nghiệp vụ theo người dùng, nhập và xuất theo số việc đồng thời, đối tác theo hạn mức ngày) và phản hồi rõ ràng khi vượt ngưỡng.
- **FR-035**: Hệ thống MUST lưu thời gian chuẩn hóa, hiển thị theo múi giờ chi nhánh, và tính ngày hiệu lực của tỷ giá và thuế theo múi giờ Việt Nam.
- **FR-036**: Hệ thống MUST hỗ trợ giao diện tiếng Việt và tiếng Anh.
- **FR-037**: Các tác vụ định kỳ và hàng loạt MUST có thể chạy lại từ điểm dừng, ghi lỗi theo từng bản ghi và không chạy trùng đồng thời.
- **FR-038**: Hệ thống MUST được sao lưu hằng ngày với bản sao ở vị trí khác và kiểm tra khôi phục định kỳ.

### Key Entities *(include if feature involves data)*

- **Người dùng**: người đăng nhập (nội bộ hoặc đối tác); có vai trò và phạm vi.
- **Vai trò và quyền**: vai trò là tập các quyền thao tác; gán cho người dùng.
- **Phạm vi**: giới hạn của người dùng theo chi nhánh, đối tác, đồng tiền, ngưỡng giá trị hợp đồng.
- **Chi nhánh**: đơn vị tổ chức; sở hữu kho và giới hạn dữ liệu nội bộ.
- **Đối tác**: nhà cung cấp hoặc khách hàng nước ngoài; có thể có tài khoản cổng; liên kết với hợp đồng, đơn, chứng từ.
- **Sản phẩm và mã HS**: hàng hóa giao dịch và phân loại hải quan; gắn với biểu thuế.
- **Biểu thuế**: thuế suất nhập khẩu và VAT, có ngày hiệu lực.
- **Tỷ giá**: giá trị quy đổi theo đồng tiền, ngày và nguồn.
- **Hợp đồng**: thỏa thuận với đối tác; có Incoterms, đồng tiền, giá trị, trạng thái duyệt.
- **Đơn hàng (nhập hoặc xuất)**: thuộc một hợp đồng; gồm các dòng hàng; có trạng thái.
- **Chứng từ**: tài liệu ngoại thương gắn với đơn hoặc lô hàng; có tệp đính kèm, người lập, người duyệt, lịch sử trạng thái.
- **Lô hàng**: một chuyến hàng gắn với đơn; có container, vận đơn, trạng thái giao nhận.
- **Kho và tồn kho**: kho theo chi nhánh; lượng hàng nhập, xuất, tồn.
- **Công nợ và thanh toán**: khoản phải thu hoặc phải trả theo đồng tiền; các khoản thanh toán đối chiếu.
- **Nhật ký kiểm toán**: bản ghi bất biến về thay đổi và truy cập.
- **Thông báo**: tin báo gửi tới người dùng khi có sự kiện nghiệp vụ.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Người dùng nội bộ nhìn thấy 100% dữ liệu thuộc phạm vi của mình và 0% dữ liệu ngoài phạm vi; mọi thử truy cập vượt phạm vi đều bị từ chối trong kiểm thử phân quyền theo từng vai trò.
- **SC-002**: Không có chứng từ nào được duyệt bởi chính người lập hoặc nộp chứng từ đó; mọi thử tự duyệt đều bị từ chối.
- **SC-003**: Nhân viên kinh doanh tạo được một đơn hàng hoàn chỉnh gắn hợp đồng trong dưới 3 phút ở lần dùng đầu tiên.
- **SC-004**: 95% thao tác mở danh sách và tìm kiếm hiển thị kết quả trong chưa đầy 1 giây từ góc nhìn người dùng; 95% thao tác nghiệp vụ thông thường phản hồi trong chưa đầy nửa giây (mục tiêu ban đầu, cần xác nhận).
- **SC-005**: Nhập một tệp 5.000 dòng hoàn tất trong chưa đầy 5 phút và mọi dòng lỗi đều được báo kèm lý do cụ thể.
- **SC-006**: 100% giao dịch ngoại tệ quy đổi theo đúng tỷ giá của ngày giao dịch, và tỷ giá dùng được truy vết lại cho từng giao dịch.
- **SC-007**: 100% thay đổi nghiệp vụ và lượt truy cập chứng từ có trong nhật ký kiểm toán, với người thực hiện và thời điểm.
- **SC-008**: Đối tác chỉ truy cập được dữ liệu của chính họ; không có trường hợp đối tác xem được dữ liệu của đối tác khác trong kiểm thử.
- **SC-009**: Khi xảy ra sự cố nghiêm trọng, dịch vụ được khôi phục trong tối đa 4 giờ và mất tối đa 24 giờ dữ liệu (đề xuất ban đầu, cần xác nhận).
- **SC-010**: Thông báo về thay đổi trạng thái chứng từ đến người liên quan trong vòng 1 phút.

## Assumptions

- Người dùng nội bộ là nhân viên các chi nhánh và giám đốc; đối tác là tổ chức nước ngoài, giao diện cổng đối tác chủ yếu bằng tiếng Anh.
- Ngoài phạm vi: kết nối trực tiếp hệ thống hải quan (tờ khai chỉ được lập và lưu trong hệ thống), tích hợp cổng thanh toán quốc tế (thanh toán nhập thủ công hoặc qua tệp đối soát), khai thuế thật (hệ thống chỉ tính theo biểu cấu hình), và ứng dụng di động riêng trong giai đoạn đầu.
- Thuế suất, biểu thuế và quy định cấu hình được, có ngày hiệu lực; người cập nhật biểu thuế và nguồn biểu thuế chưa xác định, mặc định do vai trò quản trị được ủy quyền cập nhật.
- Nguồn tỷ giá chưa chốt; mặc định hỗ trợ nguồn cấu hình được và cho phép nhập tay khi nguồn lỗi.
- Giai đoạn đầu gồm: nền tảng truy cập và phân quyền, nghiệp vụ lõi (hợp đồng, đơn, chứng từ, lô hàng, kho), thông báo và tìm kiếm, nhập hàng loạt, tài chính và cổng đối tác, rồi báo cáo và hoàn thiện kiểm thử.
- Thời gian lưu trữ chứng từ theo quy định kế toán; mặc định cấu hình được và cần xác nhận với bộ phận kế toán trước khi triển khai.
- Quy mô (số người dùng, số chi nhánh), môi trường máy chủ và ngưỡng giới hạn tần suất cụ thể chưa xác định; sẽ chốt ở bước lập kế hoạch kỹ thuật.
- Tiền tệ dùng mã quốc tế; thời gian lưu chuẩn hóa và hiển thị theo múi giờ chi nhánh.
- Hệ thống mới, không phải di chuyển dữ liệu từ hệ thống cũ.
