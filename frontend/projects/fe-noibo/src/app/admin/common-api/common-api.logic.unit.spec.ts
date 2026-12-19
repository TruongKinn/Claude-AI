import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import {
  COMMON_API_BASE,
  callLabel,
  commonApiErrorDetail,
  isValidClientCode,
  isValidRateLimit,
  outcomeLabel,
  outcomeTone,
  purgeConfirmText,
  rotateConfirmText,
} from './common-api.logic';

describe('common-api logic', () => {
  it('trỏ tới đường dẫn quản trị của platform-service', () => {
    expect(COMMON_API_BASE).toBe('/api/platform/v1/admin/common-api');
  });

  it('chỉ chấp nhận mã client chữ thường, số và gạch ngang, dài 3 đến 64 ký tự', () => {
    expect(isValidClientCode('doi-tac-01')).toBe(true);
    expect(isValidClientCode('  abc  ')).toBe(true);
    expect(isValidClientCode('ab')).toBe(false);
    expect(isValidClientCode('-abc')).toBe(false);
    expect(isValidClientCode('Doi Tac')).toBe(false);
    expect(isValidClientCode('a'.repeat(65))).toBe(false);
  });

  it('giới hạn tốc độ là số nguyên từ 1 đến 10000', () => {
    expect(isValidRateLimit(1)).toBe(true);
    expect(isValidRateLimit(10000)).toBe(true);
    expect(isValidRateLimit(0)).toBe(false);
    expect(isValidRateLimit(10001)).toBe(false);
    expect(isValidRateLimit(2.5)).toBe(false);
  });

  it('xếp màu kết quả: OK xanh, vượt giới hạn vàng, còn lại đỏ', () => {
    expect(outcomeTone('OK')).toBe('ok');
    expect(outcomeTone('RATE_LIMITED')).toBe('warn');
    expect(outcomeTone('AUTH_FAILED')).toBe('error');
    expect(outcomeTone('ERROR')).toBe('error');
  });

  it('đổi mã kết quả sang nhãn tiếng Việt, giữ nguyên mã lạ', () => {
    expect(outcomeLabel('CLIENT_DISABLED')).toBe('Client đã tắt');
    expect(outcomeLabel('UNKNOWN_CODE')).toBe('UNKNOWN_CODE');
  });

  it('xác nhận xóa nhật ký nêu rõ đúng một API', () => {
    const text = purgeConfirmText('ping');
    expect(text.title).toContain('"ping"');
    expect(text.content).toContain('không bị ảnh hưởng');
  });

  it('xác nhận xoay khóa nêu mã client', () => {
    expect(rotateConfirmText('doi-tac-01').title).toContain('"doi-tac-01"');
  });

  it('lấy detail từ problem+json, trả về null khi không có', () => {
    expect(commonApiErrorDetail({ error: { detail: ' Mã đã tồn tại ' } })).toBe('Mã đã tồn tại');
    expect(commonApiErrorDetail({ error: { detail: '' } })).toBeNull();
    expect(commonApiErrorDetail(new Error('mạng'))).toBeNull();
  });

  it('hiển thị lần gọi dạng "METHOD đường dẫn"', () => {
    expect(callLabel({ method: 'GET', path: '/api/common/v1/ping' })).toBe('GET /api/common/v1/ping');
  });
});
