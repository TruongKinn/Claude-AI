import type { DocumentFileItem, DocumentItem, DocumentStatus } from '../logistics.models';

/**
 * Logic thuần của chứng từ (không phụ thuộc Angular). Backend vẫn là nơi chặn:
 * người lập hoặc người nộp không được tự duyệt (SELF_APPROVAL_FORBIDDEN), tệp phải CLEAN trước khi nộp.
 */

export const ALLOWED_UPLOAD_EXTENSIONS = ['pdf', 'xlsx', 'png', 'jpg', 'jpeg'] as const;
/** 20 MB theo contracts/openapi/logistics-service.yaml (sizeBytes maximum 20971520). */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Cỡ tệp để hiển thị: KB dưới 1 MB, còn lại MB. */
export function formatFileSize(bytes: number | undefined): string {
  if (bytes === undefined) {
    return '—';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface DocumentActor {
  id: string;
  permissions: readonly string[];
}

export interface DocumentActions {
  /** Sửa và tải tệp khi DRAFT hoặc REJECTED. */
  canEdit: boolean;
  canUpload: boolean;
  /** Nộp: DRAFT hoặc REJECTED, có tệp và mọi tệp của phiên bản hiện tại đã CLEAN. */
  canSubmit: boolean;
  /** Duyệt và từ chối: chờ duyệt, có document:approve, và người xem không phải người lập hoặc người nộp. */
  canApprove: boolean;
  canReject: boolean;
  /** Người xem là người lập hoặc người nộp: nút duyệt bị ẩn, hiện lời nhắc. */
  isMaker: boolean;
  selfApprovalBlocked: boolean;
}

/** Tệp của phiên bản hiện tại. Thiếu số phiên bản thì coi là toàn bộ tệp. */
export function filesOfCurrentVersion(
  files: readonly DocumentFileItem[] | undefined,
  currentVersion: number | undefined,
): DocumentFileItem[] {
  const all = files ?? [];
  if (currentVersion === undefined) {
    return [...all];
  }
  return all.filter((f) => f.version === undefined || f.version === currentVersion);
}

export type ScanSummary = 'empty' | 'pending' | 'infected' | 'clean';

/** Tóm tắt quét của các tệp: nhiễm thắng đang quét, đang quét thắng đã sạch. */
export function scanSummary(files: readonly DocumentFileItem[]): ScanSummary {
  if (files.length === 0) {
    return 'empty';
  }
  if (files.some((f) => f.scanStatus === 'INFECTED')) {
    return 'infected';
  }
  if (files.some((f) => f.scanStatus === 'PENDING')) {
    return 'pending';
  }
  return 'clean';
}

export function documentActions(
  doc: Pick<DocumentItem, 'status' | 'createdBy' | 'submittedBy' | 'files' | 'currentVersion'>,
  actor: DocumentActor,
): DocumentActions {
  const has = (p: string) => actor.permissions.includes(p);
  const editable = doc.status === 'DRAFT' || doc.status === 'REJECTED';
  const isMaker =
    (doc.createdBy !== undefined && doc.createdBy === actor.id) ||
    (doc.submittedBy !== undefined && doc.submittedBy !== null && doc.submittedBy === actor.id);
  const submittable = filesOfCurrentVersion(doc.files, doc.currentVersion);
  const pendingApproval = doc.status === 'SUBMITTED';
  const canApproveHere = pendingApproval && has('document:approve') && !isMaker;
  return {
    canEdit: editable && has('document:update'),
    canUpload: editable && has('document:update'),
    canSubmit: editable && has('document:submit') && submittable.length > 0 && scanSummary(submittable) === 'clean',
    canApprove: canApproveHere,
    canReject: canApproveHere,
    isMaker,
    selfApprovalBlocked: pendingApproval && has('document:approve') && isMaker,
  };
}

export type UploadCheckError = 'EMPTY' | 'TOO_LARGE' | 'TYPE_NOT_ALLOWED';

/**
 * Kiểm tra sơ bộ phía trình duyệt (đuôi và kích thước). Kiểm theo nội dung (magic bytes) là việc của backend.
 * Trả null khi hợp lệ.
 */
export function checkUploadFile(file: { name: string; size: number }): UploadCheckError | null {
  if (file.size <= 0) {
    return 'EMPTY';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'TOO_LARGE';
  }
  const ext = file.name.includes('.') ? (file.name.split('.').pop() ?? '').toLowerCase() : '';
  return (ALLOWED_UPLOAD_EXTENSIONS as readonly string[]).includes(ext) ? null : 'TYPE_NOT_ALLOWED';
}

/** Có được sửa và nộp lại không: chỉ DRAFT và REJECTED (sơ đồ trạng thái trong data-model.md). */
export function isEditableStatus(status: DocumentStatus): boolean {
  return status === 'DRAFT' || status === 'REJECTED';
}
