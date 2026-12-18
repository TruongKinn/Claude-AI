import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { canDownloadReport, downloadState, isReportActive, isValidDateRange, reportStatusTone } from './report-download.logic';

describe('downloadState theo trạng thái job và quyền report:export', () => {
  it('DONE: sẵn sàng khi có quyền xuất, bị chặn khi không có', () => {
    expect(downloadState('DONE', true)).toBe('ready');
    expect(downloadState('DONE', false)).toBe('forbidden');
  });

  it('QUEUED và RUNNING: đang chờ, chưa có tệp, không phụ thuộc quyền', () => {
    expect(downloadState('QUEUED', true)).toBe('waiting');
    expect(downloadState('RUNNING', false)).toBe('waiting');
  });

  it('FAILED: không có tệp để tải dù có quyền', () => {
    expect(downloadState('FAILED', true)).toBe('unavailable');
    expect(downloadState('FAILED', false)).toBe('unavailable');
  });
});

describe('canDownloadReport', () => {
  it('chỉ true khi job DONE và có quyền xuất', () => {
    expect(canDownloadReport({ status: 'DONE' }, true)).toBe(true);
    expect(canDownloadReport({ status: 'DONE' }, false)).toBe(false);
    expect(canDownloadReport({ status: 'RUNNING' }, true)).toBe(false);
    expect(canDownloadReport({ status: 'FAILED' }, true)).toBe(false);
  });
});

describe('trạng thái và khoảng ngày', () => {
  it('job còn chạy cần tải lại định kỳ', () => {
    expect(isReportActive('QUEUED')).toBe(true);
    expect(isReportActive('RUNNING')).toBe(true);
    expect(isReportActive('DONE')).toBe(false);
    expect(isReportActive('FAILED')).toBe(false);
  });

  it('màu nhãn trạng thái: DONE xanh, FAILED đỏ, còn lại hổ phách', () => {
    expect(reportStatusTone('DONE')).toBe('approved');
    expect(reportStatusTone('FAILED')).toBe('rejected');
    expect(reportStatusTone('QUEUED')).toBe('pending');
  });

  it('ngày bắt đầu không được sau ngày kết thúc; thiếu một đầu thì hợp lệ', () => {
    expect(isValidDateRange('', '')).toBe(true);
    expect(isValidDateRange('2026-01-01', '2026-01-31')).toBe(true);
    expect(isValidDateRange('2026-01-01', '')).toBe(true);
    expect(isValidDateRange('2026-02-01', '2026-01-31')).toBe(false);
  });
});
