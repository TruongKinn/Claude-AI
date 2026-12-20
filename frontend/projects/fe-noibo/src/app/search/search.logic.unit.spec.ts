import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import type { SearchHit } from '../platform/platform.api';
import { groupHits, hitRoute, isSearchable, normalizeSearchQuery, scopeLabels, searchFailure } from './search.logic';

function hit(type: SearchHit['type'], id: string, title = id): SearchHit {
  return { type, id, title, highlights: [], score: 1 };
}

describe('từ khóa tìm kiếm', () => {
  it('chuẩn hóa khoảng trắng và yêu cầu ít nhất 2 ký tự', () => {
    expect(normalizeSearchQuery('  dh   0007 ')).toBe('dh 0007');
    expect(isSearchable(' a ')).toBe(false);
    expect(isSearchable(' ab ')).toBe(true);
  });
});

describe('hitRoute', () => {
  it('mở đúng màn hình chi tiết theo loại kết quả', () => {
    expect(hitRoute(hit('order', 'o1'))).toBe('/orders/o1');
    expect(hitRoute(hit('document', 'd1'))).toBe('/documents/d1');
    expect(hitRoute(hit('partner', 'p1'))).toBe('/partners/p1');
  });
});

describe('groupHits', () => {
  it('nhóm theo loại theo thứ tự cố định, bỏ nhóm rỗng, giữ thứ tự điểm trong nhóm', () => {
    const groups = groupHits([hit('partner', 'p1'), hit('order', 'o1'), hit('partner', 'p2'), hit('order', 'o2')]);
    expect(groups.map((g) => g.type)).toEqual(['order', 'partner']);
    expect(groups[0]?.items.map((h) => h.id)).toEqual(['o1', 'o2']);
    expect(groups[1]?.items).toHaveLength(2);
  });

  it('trả về danh sách rỗng khi không có kết quả', () => {
    expect(groupHits([])).toEqual([]);
  });
});

describe('scopeLabels', () => {
  const branchNames = new Map([['b1', 'Hải Phòng']]);

  it('nêu chi nhánh, đồng tiền và số đối tác trong phạm vi', () => {
    const labels = scopeLabels(
      { branchIds: ['b1'], partnerIds: ['p1', 'p2'], currencies: ['USD', 'EUR'] },
      { branchNames, isPartner: false },
    );
    expect(labels).toEqual(['Chi nhánh: Hải Phòng', 'Số đối tác trong phạm vi: 2', 'Đồng tiền: USD, EUR']);
  });

  it('chi nhánh không có tên thì hiện mã rút gọn', () => {
    const labels = scopeLabels({ branchIds: ['0000abcd-1111'] }, { branchNames, isPartner: false });
    expect(labels).toEqual(['Chi nhánh: 0000abcd']);
  });

  it('tài khoản đối tác thấy nhãn riêng và không hiện số đối tác', () => {
    const labels = scopeLabels({ partnerIds: ['p1'] }, { branchNames, isPartner: true });
    expect(labels).toEqual(['Chỉ dữ liệu của đối tác bạn']);
  });

  it('không có phạm vi nào thì hiện nhãn toàn bộ', () => {
    expect(scopeLabels(null, { branchNames, isPartner: false })).toEqual(['Toàn bộ dữ liệu bạn được xem']);
    expect(scopeLabels({}, { branchNames, isPartner: false })).toEqual(['Toàn bộ dữ liệu bạn được xem']);
  });
});

describe('searchFailure', () => {
  it('429 là giới hạn tốc độ, lỗi khác là không tìm được', () => {
    expect(searchFailure(429)).toBe('rate');
    expect(searchFailure(500)).toBe('failed');
    expect(searchFailure(undefined)).toBe('failed');
  });
});
