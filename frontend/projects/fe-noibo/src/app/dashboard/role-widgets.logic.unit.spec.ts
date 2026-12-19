import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { dashboardWidgetsFor, widgetValue, WIDGETS } from './role-widgets.logic';

const ids = (roles: string[], perms: string[]) => dashboardWidgetsFor(roles, perms).map((w) => w.id);

describe('dashboardWidgetsFor (widget theo vai trò)', () => {
  it('giám đốc XNK thấy thẻ chứng từ chờ duyệt', () => {
    const perms = ['order:approve', 'document:approve', 'shipment:read', 'finance:view'];
    expect(ids(['GIAM_DOC_XNK'], perms)).toEqual(['approvals-documents']);
    expect(ids(['GIAM_DOC_XNK'], ['order:approve'])).toEqual([]);
  });

  it('nhân viên kinh doanh không có thẻ số (đơn và hợp đồng nằm ở biểu đồ)', () => {
    expect(ids(['NV_KINH_DOANH'], ['order:read', 'contract:read', 'shipment:read'])).toEqual([]);
  });

  it('nhân viên chứng từ thấy đủ ba widget chứng từ khi có document:read', () => {
    expect(ids(['NV_CHUNG_TU'], ['document:read'])).toEqual(['documents-draft', 'documents-rejected', 'documents-pending']);
  });

  it('kế toán, kho, logistics không có thẻ số (đã có biểu đồ riêng)', () => {
    expect(ids(['KE_TOAN'], ['finance:view', 'order:read'])).toEqual([]);
    expect(ids(['THU_KHO'], ['stock:read', 'shipment:read'])).toEqual([]);
  });

  it('vai trò không có trong bảng, hoặc không có vai trò, nhận danh sách rỗng', () => {
    expect(ids(['QUAN_TRI'], ['user:manage'])).toEqual([]);
    expect(ids([], ['order:read'])).toEqual([]);
  });

  it('nhiều vai trò: hợp các widget, không trùng lặp', () => {
    expect(ids(['NV_CHUNG_TU', 'GIAM_DOC_XNK'], ['document:read', 'document:approve'])).toEqual([
      'documents-draft',
      'documents-rejected',
      'documents-pending',
      'approvals-documents',
    ]);
  });
});

describe('widgetValue', () => {
  const summary = {
    counters: [
      { key: 'documents.submitted', value: 3 },
      { key: 'documents.pending_approval', value: 0 },
      { key: 'documents.rejected', value: 2 },
    ],
  };

  it('cộng các counter khớp với widget', () => {
    const widget = WIDGETS.find((w) => w.id === 'approvals-documents');
    expect(widget && widgetValue(widget, summary)).toBe(3);
  });

  it('không có counter khớp thì trả về null (hiện dấu gạch)', () => {
    const widget = WIDGETS.find((w) => w.id === 'documents-draft');
    expect(widget && widgetValue(widget, summary)).toBeNull();
  });
});
