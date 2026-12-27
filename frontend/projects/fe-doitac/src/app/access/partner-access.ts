import type { CurrentUser } from 'shared-ui';

/** Quyền đối tác được có trên cổng này (xem contracts/permissions.md, vai trò DOI_TAC). */
export const PARTNER_PERMISSIONS = {
  orderRead: 'order:read',
  documentRead: 'document:read',
  documentDownload: 'document:download',
  orderConfirm: 'order:confirm',
  documentSubmit: 'document:partner_submit',
} as const;

/**
 * Người dùng được vào cổng đối tác: realm PARTNER và có partnerId của chính họ.
 * Tài khoản nội bộ (realm INTERNAL) bị từ chối ngay ở cổng này.
 */
export function isPartnerUser(user: CurrentUser | null | undefined): user is CurrentUser & { partnerId: string } {
  return !!user && user.realm === 'PARTNER' && typeof user.partnerId === 'string' && user.partnerId.length > 0;
}

/** Bản ghi (đơn, chứng từ) chỉ hiện khi thuộc đúng đối tác của người đăng nhập. Backend vẫn là nơi quyết định. */
export function isOwnedByPartner(recordPartnerId: string | null | undefined, partnerId: string | null | undefined): boolean {
  return !!partnerId && recordPartnerId === partnerId;
}

export type FileDownloadAccess = 'downloadable' | 'scanning' | 'blocked' | 'hidden';

/**
 * Trạng thái tải một tệp của chứng từ.
 * - 'hidden': không có quyền document:download, không hiện nút tải.
 * - 'downloadable': chỉ khi tệp đã quét xong và sạch (CLEAN).
 * - 'scanning': tệp còn PENDING, chưa tải được.
 * - 'blocked': INFECTED hoặc trạng thái lạ; không bao giờ cho tải.
 */
export function fileDownloadAccess(
  file: { scanStatus: string },
  permissions: readonly string[],
): FileDownloadAccess {
  if (!permissions.includes(PARTNER_PERMISSIONS.documentDownload)) {
    return 'hidden';
  }
  switch (file.scanStatus) {
    case 'CLEAN':
      return 'downloadable';
    case 'PENDING':
      return 'scanning';
    default:
      return 'blocked';
  }
}
