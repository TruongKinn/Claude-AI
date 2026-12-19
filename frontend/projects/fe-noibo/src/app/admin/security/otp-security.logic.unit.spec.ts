import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import {
  nextOtpTarget,
  otpConfirmText,
  otpStateLabel,
  otpSwitchState,
  realmSummary,
} from './otp-security.logic';
import type { OtpSecurityStatus, RealmOtpStatus } from './otp-security.logic';
import { otpErrorDetail } from './otp-security.api';

const on: RealmOtpStatus = { realm: 'xnk-internal', otpRequirement: 'REQUIRED', requiredActionEnabled: true, defaultAction: true };
const off: RealmOtpStatus = { realm: 'xnk-partner', otpRequirement: 'DISABLED', requiredActionEnabled: false, defaultAction: false };

const allOn: OtpSecurityStatus = { enabled: true, consistent: true, realms: [on, { ...on, realm: 'xnk-partner' }] };
const allOff: OtpSecurityStatus = { enabled: false, consistent: true, realms: [off, { ...off, realm: 'xnk-internal' }] };
const mixed: OtpSecurityStatus = { enabled: false, consistent: false, realms: [on, off] };

describe('otp security switch logic', () => {
  it('maps the three states to labels and switch targets', () => {
    expect(otpSwitchState(allOn)).toBe('on');
    expect(otpSwitchState(allOff)).toBe('off');
    expect(otpSwitchState(mixed)).toBe('mixed');
    expect(otpStateLabel(allOn)).toBe('Đang bật');
    expect(otpStateLabel(allOff)).toBe('Đang tắt');
    expect(otpStateLabel(mixed)).toBe('Chưa đồng bộ');
    expect(nextOtpTarget(allOn)).toBe(false);
    expect(nextOtpTarget(allOff)).toBe(true);
    expect(nextOtpTarget(mixed)).toBe(true);
  });

  it('warns clearly when turning OTP off, and not when turning it on', () => {
    const off = otpConfirmText(false);
    expect(off.danger).toBe(true);
    expect(off.content).toContain('yếu bảo mật');
    expect(otpConfirmText(true).danger).toBe(false);
  });

  it('summarises a realm with its OTP step and required action', () => {
    expect(realmSummary(on)).toBe('OTP bắt buộc; yêu cầu thiết lập OTP: bật');
    expect(realmSummary(off)).toBe('OTP tắt; yêu cầu thiết lập OTP: tắt');
  });

  it('reads the RFC 9457 detail from an error when present', () => {
    expect(otpErrorDetail({ error: { detail: 'Keycloak không cập nhật được realm xnk-partner' } })).toBe(
      'Keycloak không cập nhật được realm xnk-partner',
    );
    expect(otpErrorDetail({ detail: '  ' })).toBeNull();
    expect(otpErrorDetail(new Error('network'))).toBeNull();
  });
});
