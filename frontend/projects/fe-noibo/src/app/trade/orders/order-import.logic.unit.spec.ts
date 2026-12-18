import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import {
  IMPORT_MAX_BYTES,
  errorRowsView,
  importProgressPercent,
  importSummaryText,
  importUploadMessage,
  isImportTerminal,
  validateImportFile,
} from './order-import.logic';

describe('validateImportFile', () => {
  it('chỉ nhận .xlsx (không phân biệt hoa thường), tối đa 20 MB', () => {
    expect(validateImportFile({ name: 'don.xls', size: 10 })).toBe('type');
    expect(validateImportFile({ name: 'DON.XLSX', size: 10 })).toBeNull();
    expect(validateImportFile({ name: 'don.xlsx', size: 0 })).toBe('empty');
    expect(validateImportFile({ name: 'don.xlsx', size: IMPORT_MAX_BYTES })).toBeNull();
    expect(validateImportFile({ name: 'don.xlsx', size: IMPORT_MAX_BYTES + 1 })).toBe('size');
  });
});

describe('errorRowsView (hiển thị dòng lỗi)', () => {
  it('sắp theo số dòng, đổi mã trường sang nhãn cột, thay chữ thiếu bằng chữ mặc định', () => {
    const rows = errorRowsView([
      { rowNo: 42, field: 'partnerCode', message: 'Mã đối tác không tồn tại' },
      { rowNo: 7, message: '  ' },
      { rowNo: 9, field: 'legacyColumn', message: 'Sai định dạng' },
    ]);
    expect(rows.map((r) => r.rowNo)).toEqual([7, 9, 42]);
    expect(rows[0]).toMatchObject({ field: '—', message: 'Dòng không hợp lệ.' });
    expect(rows[1]).toMatchObject({ field: 'legacyColumn', message: 'Sai định dạng' });
    expect(rows[2]).toMatchObject({ field: 'Mã đối tác', message: 'Mã đối tác không tồn tại' });
  });

  it('danh sách rỗng cho bảng rỗng', () => {
    expect(errorRowsView([])).toEqual([]);
  });
});

describe('tiến độ và trạng thái job', () => {
  it('job đã xong luôn 100%; đang chạy tính theo số dòng đã xử lý trên tổng', () => {
    expect(importProgressPercent({ status: 'DONE', totalRows: 5000, okRows: 4950, errorRows: 50 })).toBe(100);
    expect(importProgressPercent({ status: 'RUNNING', totalRows: 5000, okRows: 2000, errorRows: 50 })).toBe(41);
    expect(importProgressPercent({ status: 'QUEUED', totalRows: 0 })).toBe(0);
    expect(importProgressPercent({ status: 'RUNNING', totalRows: 10, okRows: 30, errorRows: 0 })).toBe(100);
  });

  it('DONE và FAILED là trạng thái kết thúc', () => {
    expect(isImportTerminal('DONE')).toBe(true);
    expect(isImportTerminal('FAILED')).toBe(true);
    expect(isImportTerminal('RUNNING')).toBe(false);
    expect(isImportTerminal('QUEUED')).toBe(false);
  });

  it('tóm tắt số dòng hợp lệ, lỗi và tổng', () => {
    expect(importSummaryText({ totalRows: 5000, okRows: 4950, errorRows: 50 })).toBe('Hợp lệ 4950 · Lỗi 50 · Tổng 5000');
  });
});

describe('importUploadMessage', () => {
  it('nêu đúng nguyên nhân theo mã HTTP', () => {
    expect(importUploadMessage(413)).toContain('20 MB');
    expect(importUploadMessage(415)).toContain('.xlsx');
    expect(importUploadMessage(429)).toContain('quá nhiều');
    expect(importUploadMessage(500)).toBe('Không tải được tệp lên. Thử lại sau.');
  });
});
