import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import type { JobSummary } from '../admin/jobs/jobs.logic';
import {
  barPercent,
  chartWidgetsFor,
  compareCurrency,
  contractBars,
  debtGroups,
  documentBars,
  DONUT_CIRCUMFERENCE,
  donutSegments,
  hasDebt,
  jobHealthBars,
  jobHealthOf,
  orderBars,
  shipmentBars,
  type ChartBar,
  type DueItem,
} from './dashboard-charts.logic';

const keys = (roles: string[], perms: string[]) => chartWidgetsFor(roles, perms).map((w) => w.key);

const bar = (key: string, value: number): ChartBar => ({
  key,
  label: key,
  value,
  valueText: String(value),
  percent: 0,
  tone: 'pending',
  link: null,
  aria: key,
});

describe('donutSegments (vòng tỷ trọng)', () => {
  it('tỷ trọng cộng lại xấp xỉ 100% và đoạn theo đúng tỷ lệ', () => {
    const segs = donutSegments([bar('a', 1), bar('b', 3)]);
    expect(segs.map((s) => s.share)).toEqual([25, 75]);
    const [first, second] = segs;
    expect(Number(first.dash.split(' ')[0])).toBeCloseTo(DONUT_CIRCUMFERENCE * 0.25 - 2, 5);
    expect(second.offset).toBeCloseTo(-DONUT_CIRCUMFERENCE * 0.25, 5);
  });

  it('cột bằng 0 vẫn có mặt nhưng không có độ dài', () => {
    const segs = donutSegments([bar('a', 0), bar('b', 5)]);
    expect(segs).toHaveLength(2);
    expect(segs[0].share).toBe(0);
    expect(Number(segs[0].dash.split(' ')[0])).toBe(0);
  });

  it('tổng bằng 0 thì không đoạn nào được vẽ', () => {
    const segs = donutSegments([bar('a', 0), bar('b', 0)]);
    expect(segs.every((s) => s.share === 0 && Number(s.dash.split(' ')[0]) === 0)).toBe(true);
  });
});

describe('chartWidgetsFor (biểu đồ theo vai trò và quyền)', () => {
  it('nhân viên kinh doanh thấy đơn hàng và hợp đồng', () => {
    expect(keys(['NV_KINH_DOANH'], ['order:read', 'contract:read', 'shipment:read'])).toEqual([
      'orders-by-status',
      'contracts-by-status',
    ]);
  });

  it('nhân viên chứng từ chỉ thấy chứng từ', () => {
    expect(keys(['NV_CHUNG_TU'], ['order:read', 'document:read', 'shipment:read'])).toEqual([
      'documents-by-status',
    ]);
  });

  it('thủ kho và logistics thấy lô hàng', () => {
    expect(keys(['THU_KHO'], ['shipment:read', 'order:read'])).toEqual(['shipments-in-flight']);
    expect(keys(['LOGISTICS'], ['shipment:read'])).toEqual(['shipments-in-flight']);
  });

  it('kế toán thấy công nợ và không thấy đơn hàng dù có order:read', () => {
    expect(keys(['KE_TOAN'], ['finance:view', 'order:read'])).toEqual(['receivables-due']);
  });

  it('giám đốc thấy tất cả biểu đồ nghiệp vụ theo thứ tự ưu tiên', () => {
    const perms = ['order:read', 'contract:read', 'document:read', 'shipment:read', 'finance:view'];
    expect(keys(['GIAM_DOC_XNK'], perms)).toEqual([
      'orders-by-status',
      'receivables-due',
      'shipments-in-flight',
      'contracts-by-status',
      'documents-by-status',
    ]);
  });

  it('quản trị chỉ thấy tình trạng job, và cần user:manage', () => {
    expect(keys(['QUAN_TRI'], ['user:manage', 'order:read'])).toEqual(['jobs-health']);
    expect(keys(['QUAN_TRI'], ['order:read'])).toEqual([]);
  });

  it('thiếu quyền thì widget biến mất kể cả khi vai trò có trong bảng; vai trò lạ không có widget', () => {
    expect(keys(['KE_TOAN'], ['order:read'])).toEqual([]);
    expect(keys(['DOI_TAC'], ['order:read'])).toEqual([]);
    expect(keys([], ['order:read'])).toEqual([]);
  });

  it('nhiều vai trò: hợp không trùng lặp', () => {
    expect(keys(['THU_KHO', 'LOGISTICS', 'KE_TOAN'], ['shipment:read', 'finance:view'])).toEqual([
      'shipments-in-flight',
      'receivables-due',
    ]);
  });
});

describe('barPercent', () => {
  it('tỉ lệ theo giá trị lớn nhất, cột có số luôn thấy được, không có số thì 0', () => {
    expect(barPercent(10, 10)).toBe(100);
    expect(barPercent(5, 10)).toBe(50);
    expect(barPercent(1, 1000)).toBe(2);
    expect(barPercent(0, 10)).toBe(0);
    expect(barPercent(3, 0)).toBe(0);
  });
});

describe('thanh theo trạng thái', () => {
  it('đơn hàng: nhãn tiếng Việt, đường dẫn lọc theo trạng thái, nhãn truy cập có số liệu và đơn vị', () => {
    const bars = orderBars([
      { status: 'DRAFT', count: 2 },
      { status: 'APPROVED', count: 8 },
      { status: 'CANCELLED', count: 0 },
    ]);
    expect(bars.map((b) => b.label)).toEqual(['Nháp', 'Đã duyệt', 'Đã hủy']);
    expect(bars[1].link).toEqual({ route: '/orders', query: { status: 'APPROVED' } });
    expect(bars[1].percent).toBe(100);
    expect(bars[0].percent).toBe(25);
    expect(bars[2].percent).toBe(0);
    expect(bars[0].aria).toBe('Nháp: 2 đơn hàng');
  });

  it('hợp đồng và lô hàng dẫn tới đúng danh sách', () => {
    expect(contractBars([{ status: 'PENDING_APPROVAL', count: 1 }])[0].link).toEqual({
      route: '/contracts',
      query: { status: 'PENDING_APPROVAL' },
    });
    const ship = shipmentBars([{ status: 'IN_TRANSIT', count: 4 }])[0];
    expect(ship.link).toEqual({ route: '/shipments', query: { status: 'IN_TRANSIT' } });
    expect(ship.aria).toContain('4 lô hàng');
  });

  it('danh sách rỗng cho ra không có cột nào', () => {
    expect(orderBars([])).toEqual([]);
  });
});

describe('documentBars', () => {
  it('chứng từ theo trạng thái dẫn tới danh sách chứng từ đã lọc', () => {
    const bars = documentBars([
      { status: 'DRAFT', count: 3 },
      { status: 'SUBMITTED', count: 1 },
    ]);
    expect(bars.map((b) => [b.label, b.value])).toEqual([
      ['Nháp', 3],
      ['Chờ duyệt', 1],
    ]);
    expect(bars[0].link).toEqual({ route: '/documents', query: { status: 'DRAFT' } });
    expect(bars[0].aria).toBe('Nháp: 3 chứng từ');
  });
});

describe('debtGroups (công nợ đến hạn)', () => {
  const items: DueItem[] = [
    { kind: 'AR', bucket: 'OVERDUE', currency: 'USD', count: 2, outstandingAmount: '150.0000' },
    { kind: 'AR', bucket: 'DUE_30D', currency: 'USD', count: 1, outstandingAmount: '30.0000' },
    { kind: 'AR', bucket: 'DUE_7D', currency: 'VND', count: 1, outstandingAmount: '1000000.0000' },
    { kind: 'AP', bucket: 'OVERDUE', currency: 'EUR', count: 1, outstandingAmount: '70.0000' },
  ];

  it('mỗi đồng tiền một nhóm, VND đứng trước, luôn đủ ba nhóm hạn', () => {
    const groups = debtGroups(items, 'AR');
    expect(groups.map((g) => g.currency)).toEqual(['VND', 'USD']);
    expect(groups[1].bars.map((b) => b.key)).toEqual(['OVERDUE', 'DUE_7D', 'DUE_30D']);
    expect(groups[1].bars.map((b) => b.value)).toEqual([150, 0, 30]);
  });

  it('thang riêng cho từng đồng tiền và nhãn có đơn vị tiền', () => {
    const [vnd, usd] = debtGroups(items, 'AR');
    expect(vnd.bars[1].percent).toBe(100);
    expect(usd.bars[0].percent).toBe(100);
    expect(usd.bars[2].percent).toBe(20);
    expect(usd.bars[0].valueText).toContain('USD');
    expect(usd.bars[0].aria).toContain('2 khoản');
    expect(usd.totalText).toContain('180');
  });

  it('tách phải thu và phải trả; cột dẫn tới danh sách công nợ cùng loại', () => {
    expect(debtGroups(items, 'AP').map((g) => g.currency)).toEqual(['EUR']);
    expect(debtGroups(items, 'AP')[0].bars[0].link).toEqual({
      route: '/ledger',
      query: { kind: 'AP' },
    });
  });

  it('hasDebt: false khi không có khoản nào còn số dư của loại đó', () => {
    expect(hasDebt(items, 'AR')).toBe(true);
    expect(hasDebt([], 'AR')).toBe(false);
    expect(hasDebt([{ ...items[0], outstandingAmount: '0.0000' }], 'AR')).toBe(false);
  });

  it('compareCurrency: VND trước, còn lại theo chữ cái', () => {
    expect(['USD', 'VND', 'EUR'].sort(compareCurrency)).toEqual(['VND', 'EUR', 'USD']);
  });
});

describe('sức khỏe job', () => {
  const job = (over: Partial<JobSummary>): JobSummary => ({
    name: 'j',
    displayName: 'J',
    service: 'finance-service',
    cron: '0 0 1 * * *',
    timeZone: 'Asia/Ho_Chi_Minh',
    enabled: true,
    defaultCron: '0 0 1 * * *',
    manualRunnable: true,
    running: false,
    lastRun: null,
    consecutiveFailures: 0,
    failureAlert: false,
    nextRunAt: null,
    ...over,
  });

  it('phân loại: tắt, đang chạy, có lỗi, ổn định', () => {
    expect(jobHealthOf(job({ enabled: false, failureAlert: true }))).toBe('disabled');
    expect(jobHealthOf(job({ running: true }))).toBe('running');
    expect(jobHealthOf(job({ failureAlert: true }))).toBe('failing');
    expect(jobHealthOf(job({}))).toBe('ok');
  });

  it('thanh theo thứ tự có lỗi, đang chạy, ổn định, đã tắt và dẫn tới màn hình job', () => {
    const bars = jobHealthBars([
      job({}),
      job({}),
      job({ failureAlert: true }),
      job({ enabled: false }),
    ]);
    expect(bars.map((b) => [b.key, b.value])).toEqual([
      ['failing', 1],
      ['running', 0],
      ['ok', 2],
      ['disabled', 1],
    ]);
    expect(bars[0].link?.route).toBe('/scheduled-jobs');
  });
});
