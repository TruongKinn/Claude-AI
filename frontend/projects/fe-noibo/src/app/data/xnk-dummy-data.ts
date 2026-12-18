// Dữ liệu mẫu cho bản xem trước. Không gọi API. Thay bằng dữ liệu thật ở phase sau.

export type Tone = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface DocumentRow {
  code: string;
  partner: string;
  branch: string;
  amount: number;
  status: string;
  tone: Tone;
  updated: string;
}

export interface ShipmentRow {
  code: string;
  partner: string;
  route: string;
  eta: string;
  status: string;
  tone: Tone;
}

export interface ShipmentTask {
  id: string;
  title: string;
  description?: string;
  done: boolean;
}

export interface EventRow {
  at: string;
  text: string;
}

export const DOCUMENTS: DocumentRow[] = [
  { code: 'CT-2026-0412', partner: 'Shenzhen Lotus Trading', branch: 'Hải Phòng', amount: 186400, status: 'Chờ duyệt', tone: 'pending', updated: '17/12/2026 14:20' },
  { code: 'CT-2026-0411', partner: 'Kyoto Precision Parts', branch: 'Hải Phòng', amount: 92150, status: 'Đã duyệt', tone: 'approved', updated: '17/12/2026 09:05' },
  { code: 'CT-2026-0409', partner: 'Busan Marine Supply', branch: 'Hải Phòng', amount: 310780, status: 'Từ chối', tone: 'rejected', updated: '16/12/2026 16:48' },
  { code: 'CT-2026-0405', partner: 'Rotterdam Freight Co.', branch: 'Đà Nẵng', amount: 54020, status: 'Đã hủy', tone: 'cancelled', updated: '15/12/2026 11:30' },
];

export const DOCUMENT_STATUS_TABS: { key: 'all' | Tone; label: string; count: number }[] = [
  { key: 'all', label: 'Tất cả', count: 14 },
  { key: 'pending', label: 'Chờ duyệt', count: 9 },
  { key: 'approved', label: 'Đã duyệt', count: 3 },
  { key: 'rejected', label: 'Từ chối', count: 1 },
  { key: 'cancelled', label: 'Đã hủy', count: 1 },
];

export const SHIPMENTS: ShipmentRow[] = [
  { code: 'LH-2026-0412', partner: 'Shenzhen Lotus Trading', route: 'Thâm Quyến → Hải Phòng', eta: '22/12/2026', status: 'Chờ duyệt', tone: 'pending' },
  { code: 'LH-0871', partner: 'Osaka Components Ltd.', route: 'Osaka → TP. Hồ Chí Minh', eta: '18/12/2026', status: 'Đã duyệt', tone: 'approved' },
  { code: 'LH-0873', partner: 'Shanghai Tooling Co.', route: 'Thâm Quyến → Hải Phòng', eta: '19/12/2026', status: 'Đã duyệt', tone: 'approved' },
  { code: 'LH-0875', partner: 'Rotterdam Freight Co.', route: 'Rotterdam → Đà Nẵng', eta: '24/12/2026', status: 'Đã duyệt', tone: 'approved' },
];

/** Thông tin chi tiết lô hàng dùng chung cho màn hình chi tiết (dữ liệu mẫu LH-2026-0412). */
export const SHIPMENT_BASE = {
  type: 'Nhập khẩu',
  partner: 'Shenzhen Lotus Trading',
  status: 'Chờ duyệt',
  tone: 'pending' as Tone,
  incoterm: 'CIF Hải Phòng',
  portArrival: '22/12/2026',
  containers: '2 × 40HC',
  documents: [
    { name: 'Hợp đồng ngoại thương', status: 'Đã duyệt', tone: 'approved' as Tone | null },
    { name: 'Hóa đơn thương mại', status: 'Đã duyệt', tone: 'approved' as Tone | null },
    { name: 'Phiếu đóng gói', status: 'Đã duyệt', tone: 'approved' as Tone | null },
    { name: 'Vận đơn (B/L)', status: 'Chưa có', tone: null },
    { name: 'C/O mẫu E', status: 'Chờ duyệt', tone: 'pending' as Tone | null },
    { name: 'Tờ khai hải quan', status: 'Chưa có', tone: null },
  ],
  tasks: [
    { id: 't1', title: 'Xác nhận hợp đồng ngoại thương', done: true },
    { id: 't2', title: 'Duyệt hóa đơn thương mại', done: true },
    { id: 't3', title: 'Duyệt phiếu đóng gói', done: true },
    {
      id: 't4',
      title: 'Tải lên vận đơn (B/L)',
      description:
        'Hãng tàu đã phát hành vận đơn. Tải bản scan lên để bộ phận chứng từ đối chiếu với hóa đơn và phiếu đóng gói.',
      done: false,
    },
    { id: 't5', title: 'Duyệt C/O mẫu E', done: false },
    { id: 't6', title: 'Khai báo hải quan', done: false },
    { id: 't7', title: 'Nộp thuế nhập khẩu và VAT', done: false },
  ] as ShipmentTask[],
  events: [] as EventRow[],
};

export const OVERVIEW_TASKS = [
  { code: 'CT-2026-0412', text: 'Duyệt hóa đơn thương mại lô 18', age: 'Chờ 2 giờ', tone: 'pending' as Tone },
  { code: 'HD-2026-029', text: 'Duyệt hợp đồng chi tiết cơ khí', age: 'Chờ 1 ngày', tone: 'rejected' as Tone },
  { code: 'LH-0871', text: 'Cập nhật ngày thông quan', age: 'Hạn hôm nay', tone: 'pending' as Tone },
];

export const NAV_ITEMS = [
  { label: 'Tổng quan', route: '/', group: 'Nghiệp vụ', icon: 'home' },
  { label: 'Chứng từ', route: '/chung-tu', group: 'Nghiệp vụ', icon: 'doc', count: 14 },
  { label: 'Hợp đồng', route: '/hop-dong', group: 'Nghiệp vụ', icon: 'contract', badge: 'MỚI' },
  { label: 'Lô hàng', route: '/lo-hang', group: 'Nghiệp vụ', icon: 'ship' },
  { label: 'Công nợ', route: '/cong-no', group: 'Quản lý', icon: 'wallet' },
  { label: 'Báo cáo', route: '/bao-cao', group: 'Quản lý', icon: 'chart' },
  { label: 'Đối tác', route: '/doi-tac', group: 'Danh mục', icon: 'user' },
  { label: 'Sản phẩm', route: '/san-pham', group: 'Danh mục', icon: 'box' },
  { label: 'Mã HS và biểu thuế', route: '/ma-hs', group: 'Danh mục', icon: 'hash' },
  { label: 'Tỷ giá', route: '/ty-gia', group: 'Danh mục', icon: 'rate' },
];

export function formatAmount(value: number): string {
  return `${value.toLocaleString('vi-VN')} USD`;
}

export const BRANCHES = [
  { code: 'HP', label: 'Hải Phòng' },
  { code: 'HCM', label: 'TP. Hồ Chí Minh' },
  { code: 'ĐN', label: 'Đà Nẵng' },
];
