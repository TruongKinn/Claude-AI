import { describe, expect, it } from 'vitest';
import {
  EMPTY_RUN_FILTER,
  canRunNow,
  cronDraftError,
  formatDuration,
  runFilterError,
  runQueryParams,
  timeZoneChoices,
  formatCount,
  hasNext,
  hasPrevious,
  jobsBasePath,
  mergeJobLists,
  pageCount,
  runStatusTone,
  shortError,
} from './jobs.logic';
import type { JobSummary } from './jobs.logic';

const job = (overrides: Partial<JobSummary>): JobSummary => ({
  name: 'ar-ap-revaluation',
  displayName: 'Đánh giá lại công nợ',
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
  ...overrides,
});

describe('jobs.logic: đường dẫn theo service', () => {
  it('ánh xạ đúng API của finance, logistics và trade, service lạ trả null', () => {
    expect(jobsBasePath('finance-service')).toBe('/api/finance/v1/jobs');
    expect(jobsBasePath('logistics-service')).toBe('/api/logistics/v1/jobs');
    expect(jobsBasePath('trade-service')).toBe('/api/trade/v1/jobs');
    expect(jobsBasePath('platform-service')).toBeNull();
  });
});

describe('jobs.logic: nút "Chạy ngay"', () => {
  it('chỉ bật khi có user:manage, job cho chạy thủ công và không đang chạy', () => {
    expect(canRunNow(job({}), true)).toBe(true);
    expect(canRunNow(job({}), false)).toBe(false);
    expect(canRunNow(job({ manualRunnable: false }), true)).toBe(false);
    expect(canRunNow(job({ running: true }), true)).toBe(false);
  });
});

describe('jobs.logic: trạng thái và số liệu', () => {
  it('map trạng thái sang nhãn đã có kiểu xnk-status', () => {
    expect(runStatusTone('SUCCESS')).toBe('approved');
    expect(runStatusTone('FAILED')).toBe('rejected');
    expect(runStatusTone('RUNNING')).toBe('pending');
    expect(runStatusTone('SKIPPED')).toBe('cancelled');
    expect(runStatusTone(null)).toBe('cancelled');
  });

  it('số liệu null hiển thị dấu gạch, không hiển thị 0', () => {
    expect(formatCount(null)).toBe('—');
    expect(formatCount(0)).toBe('0');
    expect(formatCount(42)).toBe('42');
  });

  it('cắt thông báo lỗi dài và giữ nguyên thông báo ngắn', () => {
    expect(shortError(null)).toBe('—');
    expect(shortError('ngắn')).toBe('ngắn');
    const long = 'x'.repeat(100);
    expect(shortError(long, 20)).toHaveLength(20);
    expect(shortError(long, 20).endsWith('…')).toBe(true);
  });
});

describe('jobs.logic: phân trang lịch sử', () => {
  it('tính số trang, luôn ít nhất 1', () => {
    expect(pageCount(0, 10)).toBe(1);
    expect(pageCount(10, 10)).toBe(1);
    expect(pageCount(11, 10)).toBe(2);
  });

  it('trang đầu không có Trước; còn trang sau thì có Sau', () => {
    expect(hasPrevious(0)).toBe(false);
    expect(hasPrevious(1)).toBe(true);
    expect(hasNext(0, 25, 10)).toBe(true);
    expect(hasNext(2, 25, 10)).toBe(false);
    expect(hasNext(0, 0, 10)).toBe(false);
  });
});

describe('jobs.logic: gộp danh sách nhiều service', () => {
  it('sắp theo service rồi theo tên để thứ tự ổn định', () => {
    const merged = mergeJobLists([
      [job({ name: 'b-job', service: 'logistics-service' }), job({ name: 'z-job' })],
      [job({ name: 'a-job' })],
    ]);
    expect(merged.map((j) => j.name)).toEqual(['a-job', 'z-job', 'b-job']);
  });
});

describe('jobs.logic: kiểm tra cron trên giao diện', () => {
  it('chấp nhận đúng 6 trường, từ chối rỗng hoặc sai số trường', () => {
    expect(cronDraftError('0 0 9 * * *')).toBeNull();
    expect(cronDraftError('  */5 * * * * *  ')).toBeNull();
    expect(cronDraftError('')).toBe('Nhập biểu thức cron.');
    expect(cronDraftError('0 0 9 * *')).toContain('6 trường');
  });
});

describe('jobs.logic: bộ lọc lịch sử chạy', () => {
  it('bỏ qua bộ lọc rỗng và đổi ngày thành khoảng [từ, đến] theo giờ địa phương', () => {
    expect(runQueryParams(EMPTY_RUN_FILTER)).toEqual({});
    const params = runQueryParams({ status: 'FAILED', fromDate: '2026-12-01', toDate: '2026-12-03' });
    expect(params['status']).toBe('FAILED');
    expect(Date.parse(params['to'])).toBeGreaterThan(Date.parse(params['from']));
    // Ngày "đến" được bao gồm trọn vẹn: mốc kết thúc là 00:00 của ngày kế tiếp.
    expect(Date.parse(params['to']) - Date.parse(params['from'])).toBe(3 * 24 * 3600 * 1000);
  });

  it('báo lỗi khi từ ngày sau đến ngày', () => {
    expect(runFilterError({ status: null, fromDate: '2026-12-05', toDate: '2026-12-01' })).not.toBeNull();
    expect(runFilterError({ status: null, fromDate: '2026-12-01', toDate: '2026-12-05' })).toBeNull();
    expect(runFilterError(EMPTY_RUN_FILTER)).toBeNull();
  });
});

describe('jobs.logic: thời lượng và múi giờ', () => {
  it('thời lượng: dấu gạch khi chưa có, mili-giây dưới một giây, giây còn lại', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(850)).toBe('850 ms');
    expect(formatDuration(4_200)).toBe('4.2 s');
  });

  it('múi giờ hiện hành của job luôn có trong danh sách chọn', () => {
    expect(timeZoneChoices('Asia/Ho_Chi_Minh')).toContain('Asia/Ho_Chi_Minh');
    expect(timeZoneChoices('Pacific/Auckland')[0]).toBe('Pacific/Auckland');
  });
});
