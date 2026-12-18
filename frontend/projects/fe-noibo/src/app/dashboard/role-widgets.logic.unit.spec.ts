import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { dashboardWidgetsFor, widgetValue, WIDGETS } from './role-widgets.logic';

const ids = (roles: string[], perms: string[]) => dashboardWidgetsFor(roles, perms).map((w) => w.id);

describe('dashboardWidgetsFor (widget theo vai trò)', () => {
  it('giám đốc XNK thấy mục duyệt, vận chuyển và công nợ, không thấy tồn kho', () => {
    const perms = ['contract:approve', 'order:approve', 'document:approve', 'shipment:read', 'finance:view', 'stock:read'];
    const got = ids(['GIAM_DOC_XNK'], perms);
    expect(got).toEqual(['approvals-contracts', 'approvals-orders', 'approvals-documents', 'shipments-transit', 'receivables-overdue']);
    expect(got).not.toContain('stock-low');
  });

  it('nhân viên kinh doanh chỉ thấy widget mà quyền của mình cho phép', () => {
    expect(ids(['NV_KINH_DOANH'], ['order:read', 'contract:read', 'shipment:read'])).toEqual(['orders-open', 'shipments-transit']);
  });

  it('nhân viên chứng từ thấy đủ ba widget chứng từ khi có document:read', () => {
    expect(ids(['NV_CHUNG_TU'], ['document:read'])).toEqual(['documents-draft', 'documents-rejected', 'documents-pending']);
  });

  it('kế toán không có finance:view thì không thấy widget nào', () => {
    expect(ids(['KE_TOAN'], ['document:read'])).toEqual([]);
  });

  it('vai trò không có trong bảng, hoặc không có vai trò, nhận danh sách rỗng', () => {
    expect(ids(['QUAN_TRI'], ['user:manage'])).toEqual([]);
    expect(ids([], ['order:read'])).toEqual([]);
  });

  it('nhiều vai trò: hợp các widget, không trùng lặp', () => {
    expect(ids(['NV_CHUNG_TU', 'THU_KHO'], ['document:read', 'stock:read', 'shipment:read'])).toEqual([
      'documents-draft',
      'documents-rejected',
      'documents-pending',
      'stock-low',
      'shipments-transit',
    ]);
  });
});

describe('widgetValue', () => {
  const summary = {
    counters: [
      { key: 'orders.pending_approval', value: 3 },
      { key: 'orders.open', value: 11 },
    ],
  };

  it('cộng các counter khớp với widget', () => {
    const widget = WIDGETS.find((w) => w.id === 'approvals-orders');
    expect(widget && widgetValue(widget, summary)).toBe(3);
  });

  it('không có counter khớp thì trả về null (hiện dấu gạch)', () => {
    const widget = WIDGETS.find((w) => w.id === 'stock-low');
    expect(widget && widgetValue(widget, summary)).toBeNull();
  });
});
