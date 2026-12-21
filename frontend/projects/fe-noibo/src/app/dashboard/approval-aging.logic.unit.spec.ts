import { describe, expect, it } from 'vitest';
import { ageInDays, agingBuckets, barPercent } from './approval-aging.logic';

const today = new Date(2026, 11, 21); // 21/12/2026, giờ địa phương

describe('ageInDays', () => {
  it('tính số ngày lịch từ ngày chờ đến hôm nay', () => {
    expect(ageInDays('2026-12-19', today)).toBe(2);
    expect(ageInDays('2026-12-01', today)).toBe(20);
    expect(ageInDays('2026-12-21', today)).toBe(0);
  });

  it('ngày trong tương lai coi như 0 và ngày thiếu hoặc sai định dạng trả về null', () => {
    expect(ageInDays('2027-01-05', today)).toBe(0);
    expect(ageInDays(undefined, today)).toBeNull();
    expect(ageInDays('21/12/2026', today)).toBeNull();
  });
});

describe('agingBuckets', () => {
  it('xếp từng mục vào đúng nhóm, kể cả ranh giới 7, 8, 14, 15, 30, 31', () => {
    const buckets = agingBuckets([0, 7, 8, 14, 15, 30, 31, 200]);
    expect(buckets.map((b) => b.count)).toEqual([2, 2, 2, 2]);
  });

  it('bỏ qua mục không có tuổi', () => {
    const buckets = agingBuckets([null, 3, null]);
    expect(buckets.map((b) => b.count)).toEqual([1, 0, 0, 0]);
  });

  it('không có mục nào thì mọi nhóm bằng 0', () => {
    expect(agingBuckets([]).every((b) => b.count === 0)).toBe(true);
  });
});

describe('barPercent', () => {
  it('quy về phần trăm so với cột cao nhất', () => {
    expect(barPercent(2, [2, 4, 1, 0])).toBe(50);
    expect(barPercent(4, [2, 4, 1, 0])).toBe(100);
    expect(barPercent(0, [2, 4, 1, 0])).toBe(0);
  });

  it('khi tất cả bằng 0 thì trả về 0, không chia cho 0', () => {
    expect(barPercent(0, [0, 0])).toBe(0);
  });
});
