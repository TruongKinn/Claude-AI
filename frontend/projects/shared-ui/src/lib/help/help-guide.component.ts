import { ChangeDetectionStrategy, Component, computed, input, signal, inject } from '@angular/core';
import { FLOW_ACTORS, FlowEdge, FlowNode, XnkFlowDiagramComponent } from './flow-diagram.component';

import { xnkT, XnkI18n } from '../i18n/xnk-i18n';
import { NzTableModule } from 'ng-zorro-antd/table';
interface GuideRole {
  role: string;
  account: string;
  does: string;
}

interface GuideRight {
  action: string;
  actors: string[];
  perm: string;
}

interface GuideTab {
  id: string;
  title: string;
  intro: string;
  nodes?: FlowNode[];
  edges?: FlowEdge[];
  points?: string[];
  roles?: GuideRole[];
  rights?: GuideRight[];
}

const COL = 344;
const ROW = 190;

function internalTabs(): GuideTab[] {
  return [
  {
    id: 'overview',
    title: xnkT('Luồng tổng thể'),
    intro:
      xnkT('Một lô hàng đi từ danh mục dữ liệu gốc, qua hợp đồng và đơn hàng, đến chứng từ, vận chuyển, công nợ và báo cáo. Nhãn màu ở mỗi bước là các vai trò được thao tác ở bước đó.'),
    nodes: [
      { id: 'dm', x: 0, y: 0, title: xnkT('1. Danh mục'), note: xnkT('Đối tác, sản phẩm, mã HS, thuế: Quản trị. Tỷ giá: Kế toán'), actors: ['QT', 'KT'] },
      { id: 'hd', x: COL, y: 0, title: xnkT('2. Hợp đồng'), note: xnkT('Kinh doanh lập và nộp, Giám đốc duyệt'), actors: ['KD', 'GD'] },
      { id: 'dh', x: COL * 2, y: 0, title: xnkT('3. Đơn hàng'), note: xnkT('Lập từ hợp đồng đã duyệt, Giám đốc duyệt'), actors: ['KD', 'GD'] },
      { id: 'ct', x: COL * 3, y: 0, title: xnkT('4a. Chứng từ'), note: xnkT('Lập, nộp, duyệt; tệp được quét mã độc'), actors: ['CT', 'GD', 'LG'] },
      { id: 'lh', x: COL * 2, y: ROW, title: xnkT('4b. Lô hàng'), note: xnkT('Đặt chỗ, vận chuyển, thông quan, giao hàng'), actors: ['LG'] },
      { id: 'cn', x: COL * 3, y: ROW, title: xnkT('5a. Công nợ, thuế, thanh toán'), note: xnkT('Tính thuế, quy đổi tỷ giá, ghi thanh toán'), actors: ['KT'], tone: 'good' },
      { id: 'tk', x: COL * 2, y: ROW * 2, title: xnkT('5b. Tồn kho'), note: xnkT('Nhập, xuất kho theo lô hàng'), actors: ['TK'] },
      { id: 'bc', x: COL * 3, y: ROW * 2, title: xnkT('6. Báo cáo'), note: xnkT('Tổng hợp theo chi nhánh, xuất tệp'), actors: ['GD', 'KT'], tone: 'end' },
    ],
    edges: [
      { from: 'dm', to: 'hd' },
      { from: 'hd', to: 'dh', label: xnkT('Đã duyệt') },
      { from: 'dh', to: 'ct' },
      { from: 'dh', to: 'lh' },
      { from: 'ct', to: 'cn' },
      { from: 'lh', to: 'tk' },
      { from: 'cn', to: 'bc' },
      { from: 'tk', to: 'bc' },
    ],
    points: [
      xnkT('Dữ liệu hiển thị theo chi nhánh bạn đang làm việc; đổi chi nhánh ở ô trên cùng thanh bên.'),
      xnkT('Người lập hoặc người nộp không được tự duyệt bản ghi của mình.'),
      xnkT('Biểu tượng chuông báo ngay khi có việc cần bạn xử lý.'),
    ],
  },
  {
    id: 'approval',
    title: xnkT('Duyệt hợp đồng và đơn hàng'),
    intro: xnkT('Kinh doanh lập và nộp, Giám đốc XNK duyệt. Bản bị từ chối quay về Kinh doanh sửa rồi nộp lại.'),
    nodes: [
      { id: 'h1', x: 0, y: 0, title: xnkT('Hợp đồng: Nháp'), note: xnkT('Lập và sửa; sửa được cả khi đã duyệt'), actors: ['KD'] },
      { id: 'h2', x: COL, y: 0, title: xnkT('Chờ duyệt'), note: xnkT('Đã nộp, không sửa được'), actors: ['GD'] },
      { id: 'h3', x: COL * 2, y: 0, title: xnkT('Đã duyệt'), note: xnkT('Dùng để lập đơn hàng'), tone: 'good' },
      { id: 'h4', x: COL * 3, y: 0, title: xnkT('Đã đóng'), note: xnkT('Hết hiệu lực hoặc hoàn tất'), tone: 'end' },
      { id: 'h5', x: COL * 2, y: ROW, title: xnkT('Từ chối'), note: xnkT('Có lý do, sửa lại rồi nộp lại'), actors: ['KD'], tone: 'bad' },
      { id: 'o1', x: 0, y: ROW * 2 + 40, title: xnkT('Đơn hàng: Nháp'), note: xnkT('Chỉ lập cho hợp đồng đã duyệt, còn hiệu lực'), actors: ['KD'] },
      { id: 'o2', x: COL, y: ROW * 2 + 40, title: xnkT('Đã nộp'), note: xnkT('Chờ Giám đốc duyệt'), actors: ['GD'] },
      { id: 'o3', x: COL * 2, y: ROW * 2 + 40, title: xnkT('Đã duyệt'), note: xnkT('Chuyển sang thực hiện'), tone: 'good' },
      { id: 'o4', x: COL * 3, y: ROW * 2 + 40, title: xnkT('Đang thực hiện'), note: xnkT('Chứng từ và lô hàng chạy song song'), actors: ['CT', 'LG'] },
      { id: 'o5', x: COL * 3, y: ROW * 3 + 40, title: xnkT('Hoàn tất'), tone: 'end' },
      { id: 'o6', x: COL * 2, y: ROW * 3 + 40, title: xnkT('Từ chối'), note: xnkT('Quay lại Nháp để sửa'), actors: ['KD'], tone: 'bad' },
    ],
    edges: [
      { from: 'h1', to: 'h2', label: xnkT('Nộp') },
      { from: 'h2', to: 'h3', label: xnkT('Duyệt') },
      { from: 'h3', to: 'h4' },
      { from: 'h2', to: 'h5', label: xnkT('Từ chối') },
      { from: 'h5', to: 'h1', label: xnkT('Sửa lại') },
      { from: 'o1', to: 'o2', label: xnkT('Nộp') },
      { from: 'o2', to: 'o3', label: xnkT('Duyệt') },
      { from: 'o3', to: 'o4' },
      { from: 'o4', to: 'o5' },
      { from: 'o2', to: 'o6', label: xnkT('Từ chối') },
    ],
    points: [
      xnkT('Chỉ Giám đốc XNK có quyền duyệt hợp đồng và đơn hàng; Kế toán và các vai trò khác chỉ xem.'),
      xnkT('Nút sửa (bút chì) chỉ hiện khi bản ghi còn sửa được và bạn có quyền.'),
      xnkT('Hệ thống báo vượt ngưỡng hoặc vượt hạn mức thì nhờ người có quyền cao hơn xử lý thay vì thử lại.'),
    ],
  },
  {
    id: 'logistics',
    title: xnkT('Chứng từ và lô hàng'),
    intro: xnkT('Nhân viên chứng từ lập và nộp; Giám đốc XNK hoặc Logistics duyệt. Logistics cập nhật từng chặng của lô hàng.'),
    nodes: [
      { id: 'c1', x: 0, y: 0, title: xnkT('Chứng từ: Nháp'), note: xnkT('Lập, sửa, đính kèm tệp'), actors: ['CT'] },
      { id: 'c2', x: COL, y: 0, title: xnkT('Đã nộp'), note: xnkT('Tệp quét mã độc xong mới nộp được'), actors: ['GD', 'LG'] },
      { id: 'c3', x: COL * 2, y: 0, title: xnkT('Đã duyệt'), note: xnkT('Được tải xuống; không sửa trực tiếp'), tone: 'good' },
      { id: 'c4', x: COL * 3, y: 0, title: xnkT('Đã thay thế'), note: xnkT('Có bản mới thay bản này'), tone: 'end' },
      { id: 'c5', x: COL * 2, y: ROW, title: xnkT('Từ chối'), note: xnkT('Sửa lại rồi nộp lại'), actors: ['CT'], tone: 'bad' },
      { id: 's1', x: 0, y: ROW * 2 + 40, title: xnkT('Lô hàng: Dự kiến'), note: xnkT('Logistics cập nhật mọi chặng'), actors: ['LG'] },
      { id: 's2', x: COL, y: ROW * 2 + 40, title: xnkT('Đã đặt chỗ') },
      { id: 's3', x: COL * 2, y: ROW * 2 + 40, title: xnkT('Đang vận chuyển'), note: xnkT('Đường biển hoặc đường hàng không') },
      { id: 's4', x: COL * 3, y: ROW * 2 + 40, title: xnkT('Đã đến cảng') },
      { id: 's5', x: 0, y: ROW * 3 + 40, title: xnkT('Thông quan'), note: xnkT('Hải quan kiểm tra; Hải quan chỉ xem'), actors: ['HQ'] },
      { id: 's6', x: COL, y: ROW * 3 + 40, title: xnkT('Đã giao'), tone: 'good' },
      { id: 's7', x: COL * 2, y: ROW * 3 + 40, title: xnkT('Đã đóng'), tone: 'end' },
    ],
    edges: [
      { from: 'c1', to: 'c2', label: xnkT('Nộp') },
      { from: 'c2', to: 'c3', label: xnkT('Duyệt') },
      { from: 'c3', to: 'c4' },
      { from: 'c2', to: 'c5', label: xnkT('Từ chối') },
      { from: 's1', to: 's2' },
      { from: 's2', to: 's3' },
      { from: 's3', to: 's4' },
      { from: 's4', to: 's5' },
      { from: 's5', to: 's6' },
      { from: 's6', to: 's7' },
    ],
    points: [
      xnkT('Thủ kho ghi nhập, xuất kho ở mục Tồn kho; số liệu tồn cập nhật theo từng phiếu.'),
      xnkT('Chứng từ đã duyệt không sửa trực tiếp, hãy lập bản mới để thay thế.'),
    ],
  },
  {
    id: 'finance',
    title: xnkT('Công nợ, thuế và tỷ giá'),
    intro: xnkT('Thuế tính theo biểu thuế có hiệu lực vào ngày tính thuế; tiền quy đổi theo tỷ giá của ngày đó. Kế toán ghi thanh toán và đối soát.'),
    nodes: [
      { id: 'a1', x: 0, y: 0, title: xnkT('Mã HS và biểu thuế'), note: xnkT('Có ngày hiệu lực, không chồng nhau'), actors: ['QT'] },
      { id: 'a2', x: 0, y: ROW, title: xnkT('Tỷ giá theo ngày'), note: xnkT('Nhập tay hoặc từ tệp CSV'), actors: ['KT'] },
      { id: 'a3', x: COL, y: ROW / 2, title: xnkT('Tính thuế và quy đổi'), note: xnkT('Hệ thống tự tính theo ngày tính thuế') },
      { id: 'a4', x: COL * 2, y: ROW / 2, title: xnkT('Công nợ: Mở'), note: xnkT('Ghi theo đối tác và đồng tiền'), actors: ['KT'] },
      { id: 'a5', x: COL * 3, y: 0, title: xnkT('Thanh toán một phần'), note: xnkT('Ghi thanh toán, phân bổ vào công nợ'), actors: ['KT'] },
      { id: 'a6', x: COL * 3, y: ROW, title: xnkT('Đã tất toán'), tone: 'good' },
      { id: 'a7', x: COL * 3, y: ROW * 2, title: xnkT('Đã hủy'), tone: 'bad' },
    ],
    edges: [
      { from: 'a1', to: 'a3' },
      { from: 'a2', to: 'a3' },
      { from: 'a3', to: 'a4' },
      { from: 'a4', to: 'a5', label: xnkT('Thanh toán') },
      { from: 'a5', to: 'a6', label: xnkT('Đủ tiền') },
      { from: 'a4', to: 'a7', label: xnkT('Hủy') },
    ],
    points: [
      xnkT('Thiếu tỷ giá cho đồng tiền và ngày cần dùng thì hệ thống báo thiếu: Kế toán nhập tỷ giá rồi thử lại.'),
      xnkT('Khoảng ngày hiệu lực của hai biểu thuế cùng mã HS và loại thuế không được chồng nhau.'),
      xnkT('Việc tính lại công nợ theo tỷ giá chạy định kỳ; một thời điểm chỉ có một lượt chạy.'),
    ],
  },
  {
    id: 'rights',
    title: xnkT('Ai được làm gì'),
    intro: xnkT('Quyền của bạn quyết định menu và nút bạn thấy. Không thấy một chức năng nghĩa là vai trò của bạn chưa được cấp quyền đó.'),
    rights: [
      { action: xnkT('Xem hợp đồng'), actors: ['GD', 'KT', 'CT', 'KD'], perm: 'contract:read' },
      { action: xnkT('Lập, sửa, nộp hợp đồng'), actors: ['KD'], perm: 'contract:create, update, submit' },
      { action: xnkT('Duyệt hợp đồng'), actors: ['GD'], perm: 'contract:approve' },
      { action: xnkT('Xem đơn hàng'), actors: ['GD', 'KD', 'KT', 'LG', 'CT', 'TK', 'DT'], perm: 'order:read' },
      { action: xnkT('Lập, sửa, nộp, nhập hàng loạt đơn hàng'), actors: ['KD'], perm: 'order:create, update, submit, import' },
      { action: xnkT('Duyệt đơn hàng'), actors: ['GD'], perm: 'order:approve' },
      { action: xnkT('Xem và tải chứng từ'), actors: ['GD', 'KD', 'KT', 'LG', 'CT', 'HQ', 'DT'], perm: 'document:read, download' },
      { action: xnkT('Lập, sửa, nộp chứng từ'), actors: ['CT'], perm: 'document:create, update, submit' },
      { action: xnkT('Duyệt chứng từ'), actors: ['GD', 'LG'], perm: 'document:approve' },
      { action: xnkT('Xem lô hàng'), actors: ['GD', 'KD', 'KT', 'LG', 'CT', 'TK', 'HQ'], perm: 'shipment:read' },
      { action: xnkT('Cập nhật lô hàng'), actors: ['LG'], perm: 'shipment:manage' },
      { action: xnkT('Xem tồn kho'), actors: ['GD', 'KT', 'LG', 'TK'], perm: 'stock:read' },
      { action: xnkT('Nhập, xuất kho'), actors: ['TK'], perm: 'stock:move' },
      { action: xnkT('Xem công nợ và tỷ giá'), actors: ['GD', 'KT'], perm: 'finance:view' },
      { action: xnkT('Nhập tỷ giá'), actors: ['KT'], perm: 'rate:manage' },
      { action: xnkT('Ghi thanh toán, tính lại công nợ'), actors: ['KT'], perm: 'payment:record, finance:revalue' },
      { action: xnkT('Xem biểu thuế'), actors: ['GD', 'KD', 'KT', 'QT'], perm: 'tax:read' },
      { action: xnkT('Quản lý mã HS và biểu thuế'), actors: ['QT'], perm: 'tax:manage' },
      { action: xnkT('Quản lý đối tác, sản phẩm, chi nhánh'), actors: ['QT'], perm: 'partner:manage, product:manage, branch:manage' },
      { action: xnkT('Quản lý người dùng'), actors: ['QT'], perm: 'user:manage' },
      { action: xnkT('Xem báo cáo'), actors: ['GD', 'KD', 'KT', 'LG', 'CT', 'TK'], perm: 'report:view' },
      { action: xnkT('Xuất báo cáo'), actors: ['GD', 'KT'], perm: 'report:export' },
      { action: xnkT('Xem nhật ký thay đổi'), actors: ['GD', 'QT'], perm: 'audit:view' },
    ],
  },
  {
    id: 'roles',
    title: xnkT('Tài khoản mẫu'),
    intro: xnkT('Các tài khoản dùng thử trong môi trường phát triển, mỗi tài khoản một vai trò.'),
    roles: [
      { role: 'GIAM_DOC_XNK', account: 'gd.hn', does: xnkT('Duyệt hợp đồng, đơn hàng, chứng từ; xem hầu hết nghiệp vụ') },
      { role: 'NV_KINH_DOANH', account: 'kd.hn', does: xnkT('Lập hợp đồng và đơn hàng, nộp duyệt') },
      { role: 'KE_TOAN', account: 'kt.hn', does: xnkT('Công nợ, thanh toán, tỷ giá, đối soát') },
      { role: 'NV_CHUNG_TU', account: 'ct.hn', does: xnkT('Lập, nộp chứng từ và tệp đính kèm') },
      { role: 'LOGISTICS', account: 'lg.hn', does: xnkT('Cập nhật lô hàng, duyệt chứng từ') },
      { role: 'THU_KHO', account: 'tk.hn', does: xnkT('Nhập, xuất kho, xem tồn kho') },
      { role: 'HAI_QUAN_XEM', account: 'hq.hn', does: xnkT('Chỉ xem chứng từ, lô hàng') },
      { role: 'QUAN_TRI', account: 'qt.hn', does: xnkT('Người dùng, đối tác, sản phẩm, chi nhánh, mã HS và biểu thuế') },
    ],
  },
  ];
}

function partnerTabs(): GuideTab[] {
  return [
  {
    id: 'partner',
    title: xnkT('Cổng đối tác'),
    intro: xnkT('Cổng đối tác cho bạn theo dõi đơn hàng, lô hàng, chứng từ và công nợ của chính doanh nghiệp bạn với chúng tôi.'),
    nodes: [
      { id: 'p1', x: 0, y: ROW / 2, title: xnkT('Đăng nhập'), note: xnkT('Tài khoản đối tác do chúng tôi cấp'), actors: ['DT'] },
      { id: 'p2', x: COL, y: ROW / 2, title: xnkT('Tổng quan'), note: xnkT('Số liệu và việc cần bạn xử lý'), actors: ['DT'] },
      { id: 'p3', x: COL * 2, y: 0, title: xnkT('Đơn hàng'), note: xnkT('Xem trạng thái từng đơn'), actors: ['DT'] },
      { id: 'p4', x: COL * 2, y: ROW, title: xnkT('Lô hàng'), note: xnkT('Chặng vận chuyển hiện tại'), actors: ['DT'] },
      { id: 'p5', x: COL * 3, y: 0, title: xnkT('Chứng từ'), note: xnkT('Xem và tải chứng từ đã duyệt'), actors: ['DT'] },
      { id: 'p6', x: COL * 3, y: ROW, title: xnkT('Công nợ'), note: xnkT('Số còn phải thanh toán'), actors: ['DT'], tone: 'good' },
    ],
    edges: [
      { from: 'p1', to: 'p2' },
      { from: 'p2', to: 'p3' },
      { from: 'p2', to: 'p4' },
      { from: 'p3', to: 'p5' },
      { from: 'p4', to: 'p6' },
    ],
    points: [
      xnkT('Bạn chỉ thấy dữ liệu của doanh nghiệp mình, không thấy của đối tác khác.'),
      xnkT('Cổng đối tác chỉ cho xem và tải; việc lập, sửa và duyệt do nhân viên của chúng tôi thực hiện.'),
      xnkT('Biểu tượng chuông cho biết khi trạng thái đơn hoặc lô hàng thay đổi.'),
      xnkT('Cần hỗ trợ hoặc phát hiện sai số liệu, liên hệ nhân viên phụ trách của chúng tôi.'),
    ],
  },
  ];
}

/** Hướng dẫn sử dụng hệ thống: sơ đồ luồng và ma trận quyền theo nhóm nghiệp vụ. Nội dung theo loại tài khoản. */
@Component({
  selector: 'xnk-help-guide',
  imports: [NzTableModule, XnkFlowDiagramComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 18px;
    }
    .tab {
      padding: 8px 18px;
      border: 1px solid #d5dfdb;
      border-radius: 999px;
      background: var(--xnk-paper);
      font: inherit;
      font-size: 14px;
      color: var(--xnk-text);
      cursor: pointer;
    }
    .tab:hover {
      border-color: #9bb3ab;
    }
    .tab[aria-selected='true'] {
      border-color: #14211d;
      background: #14211d;
      color: #ffffff;
    }
    .tab:focus-visible {
      outline: 2px solid #1f6f5c;
      outline-offset: 2px;
    }
    .intro {
      margin: 0 0 14px;
      max-width: 90ch;
      line-height: 1.65;
      font-size: 14.5px;
      color: var(--xnk-text);
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 12px;
    }
    .chip {
      padding: 1px 9px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      line-height: 1.6;
      white-space: nowrap;
    }
    .diagram {
      padding: 22px 24px;
      border: 1px solid #e0e8e5;
      border-radius: 12px;
      background: linear-gradient(#f9fbfa, #f9fbfa);
    }
    .points {
      margin: 22px 0 0;
      padding-left: 22px;
      max-width: 90ch;
      line-height: 1.75;
      font-size: 14.5px;
      color: var(--xnk-text);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
    }
    th,
    td {
      padding: 12px 16px;
      border-top: 1px solid #e3eae7;
      text-align: left;
      vertical-align: top;
    }
    th {
      border-top: 0;
      background: var(--xnk-paper);
      color: var(--xnk-text-muted);
      font-weight: 500;
    }
    td.who {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    code {
      font-size: 12px;
      color: var(--xnk-text);
    }
  `,
  template: `
    <div class="tabs" role="tablist" [attr.aria-label]="i18n.t('Chủ đề hướng dẫn')">
      @for (t of tabs(); track t.id) {
        <button
          type="button"
          class="tab"
          role="tab"
          [attr.aria-selected]="t.id === current().id"
          (click)="selected.set(t.id)"
        >
          {{ t.title }}
        </button>
      }
    </div>

    <p class="intro">{{ current().intro }}</p>

    @if (current().nodes; as nodes) {
      <div class="legend" [attr.aria-label]="i18n.t('Chú giải vai trò')">
        @for (a of legend(); track a.key) {
          <span class="chip" [style.background]="a.bg" [style.color]="a.fg">{{ i18n.t(a.label) }}</span>
        }
      </div>
      <div class="diagram">
        <xnk-flow-diagram [nodes]="nodes" [edges]="current().edges ?? []" [label]="current().title" />
      </div>
    }

    @if (current().rights; as rights) {
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th scope="col">{{ i18n.t('Hành động') }}</th>
            <th scope="col">{{ i18n.t('Vai trò được phép') }}</th>
            <th scope="col">{{ i18n.t('Quyền') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rights; track r.action) {
            <tr>
              <td>{{ r.action }}</td>
              <td class="who">
                @for (k of r.actors; track k) {
                  <span class="chip" [style.background]="actors[k].bg" [style.color]="actors[k].fg">{{ actors[k].label }}</span>
                }
              </td>
              <td>
                <code>{{ r.perm }}</code>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    @if (current().roles; as roles) {
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th scope="col">{{ i18n.t('Vai trò') }}</th>
            <th scope="col">{{ i18n.t('Tài khoản mẫu') }}</th>
            <th scope="col">{{ i18n.t('Phụ trách') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (r of roles; track r.role) {
            <tr>
              <td>
                <code>{{ r.role }}</code>
              </td>
              <td>
                <code>{{ r.account }}</code>
              </td>
              <td>{{ r.does }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    @if (current().points; as points) {
      <ul class="points">
        @for (p of points; track p) {
          <li>{{ p }}</li>
        }
      </ul>
    }
  `,
})
export class XnkHelpGuideComponent {
  protected readonly i18n = inject(XnkI18n);
  /** 'partner' hiển thị hướng dẫn cổng đối tác; mặc định là hướng dẫn nội bộ. */
  readonly audience = input<'internal' | 'partner'>('internal');

  protected readonly actors = FLOW_ACTORS;
  protected readonly selected = signal<string | null>(null);
  protected readonly tabs = computed(() => (this.audience() === 'partner' ? partnerTabs() : internalTabs()));
  protected readonly current = computed(() => this.tabs().find((t) => t.id === this.selected()) ?? this.tabs()[0]);

  /** Chú giải: chỉ các vai trò xuất hiện trong sơ đồ đang xem, theo thứ tự xuất hiện. */
  protected readonly legend = computed(() => {
    const seen: string[] = [];
    for (const n of this.current().nodes ?? []) {
      for (const k of n.actors ?? []) {
        if (!seen.includes(k)) {
          seen.push(k);
        }
      }
    }
    return seen.filter((k) => FLOW_ACTORS[k]).map((k) => ({ key: k, ...FLOW_ACTORS[k] }));
  });
}
