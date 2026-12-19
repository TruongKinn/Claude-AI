/** Logic thuần của công tắc OTP (không phụ thuộc Angular): nhãn, trạng thái đích và nội dung xác nhận. */

/** Một realm trong trạng thái đọc từ Keycloak (RealmStatus trong master-service.yaml). */
export interface RealmOtpStatus {
  realm: string;
  /** REQUIRED hoặc DISABLED (bước auth-otp-form của luồng browser). */
  otpRequirement: string;
  requiredActionEnabled: boolean;
  defaultAction: boolean;
}

/** OtpSecurityStatus: enabled = mọi realm bật đủ; consistent = các realm giống nhau. */
export interface OtpSecurityStatus {
  enabled: boolean;
  consistent: boolean;
  realms: RealmOtpStatus[];
}

export type OtpSwitchState = 'on' | 'off' | 'mixed';

export function otpSwitchState(status: OtpSecurityStatus): OtpSwitchState {
  if (status.enabled) {
    return 'on';
  }
  return status.consistent ? 'off' : 'mixed';
}

export function otpStateLabel(status: OtpSecurityStatus): string {
  switch (otpSwitchState(status)) {
    case 'on':
      return 'Đang bật';
    case 'off':
      return 'Đang tắt';
    default:
      return 'Chưa đồng bộ';
  }
}

/** Giá trị gửi lên khi bấm công tắc: ngược với trạng thái hiện tại (trạng thái lẫn lộn thì bật để đồng bộ). */
export function nextOtpTarget(status: OtpSecurityStatus): boolean {
  return !status.enabled;
}

/** Nội dung hộp xác nhận. Tắt OTP làm yếu bảo mật nên nêu rõ hậu quả. */
export function otpConfirmText(target: boolean): { title: string; content: string; danger: boolean } {
  if (target) {
    return {
      title: 'Bật xác thực hai lớp (OTP)?',
      content:
        'Mọi tài khoản nội bộ và đối tác sẽ phải nhập mã OTP khi đăng nhập. Tài khoản chưa thiết lập OTP sẽ được yêu cầu thiết lập ở lần đăng nhập tiếp theo.',
      danger: false,
    };
  }
  return {
    title: 'Tắt xác thực hai lớp (OTP)?',
    content:
      'Tắt OTP làm yếu bảo mật: đăng nhập chỉ cần mật khẩu ở mọi realm nội bộ và đối tác, cho đến khi bật lại. Chỉ tắt khi thật sự cần.',
    danger: true,
  };
}

/** Nhãn tóm tắt một realm cho bảng chi tiết. */
export function realmSummary(realm: RealmOtpStatus): string {
  const otp = realm.otpRequirement === 'REQUIRED' ? 'OTP bắt buộc' : 'OTP tắt';
  const setup = realm.requiredActionEnabled && realm.defaultAction ? 'yêu cầu thiết lập OTP: bật' : 'yêu cầu thiết lập OTP: tắt';
  return `${otp}; ${setup}`;
}
