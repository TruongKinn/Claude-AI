import { serverValidationDetail, xnkT } from 'shared-ui';
import type { PlatformService } from 'api-client';

export type DefinitionBody = PlatformService.WorkflowDefinitionBody;

export function parseDefinition(text: string): {
  definition: DefinitionBody | null;
  error: string | null;
} {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { definition: null, error: xnkT('Nội dung không phải JSON hợp lệ.') };
  }
  const d = value as Partial<DefinitionBody> | null;
  if (!d || typeof d.key !== 'string' || !d.key || !d.trigger || !Array.isArray(d.nodes)) {
    return { definition: null, error: xnkT('Định nghĩa cần có key, trigger và nodes.') };
  }
  return { definition: d as DefinitionBody, error: null };
}

export function parseHolidays(text: string): { dates: string[]; invalid: string[] } {
  const dates = new Set<string>();
  const invalid: string[] = [];
  for (const item of text.split(/[\s,;]+/).filter(Boolean)) {
    const time = /^\d{4}-\d{2}-\d{2}$/.test(item) ? Date.parse(`${item}T00:00:00Z`) : NaN;
    // Date.parse chấp nhận 30/02 và đẩy sang tháng sau, nên so lại chuỗi.
    if (!Number.isNaN(time) && new Date(time).toISOString().startsWith(item)) {
      dates.add(item);
    } else {
      invalid.push(item);
    }
  }
  return { dates: [...dates], invalid };
}

export function workflowErrorMessage(err: unknown): string {
  const e = err as {
    status?: number;
    httpStatus?: number;
    error?: { detail?: string };
    problem?: { detail?: string };
  } | null;
  const status = e?.httpStatus ?? e?.status;
  if (status === 403) return xnkT('Bạn không có quyền thực hiện thao tác này.');
  const reason = serverValidationDetail(err) ?? e?.problem?.detail ?? e?.error?.detail;
  if (reason && (status === 409 || status === 422)) return reason;
  if (status === 409) return xnkT('Quy trình vừa thay đổi. Tải lại rồi thử lại.');
  return xnkT('Không thực hiện được. Thử lại sau.');
}

/** Bước EVENT chỉ hoàn thành theo sự kiện nghiệp vụ; backend trả 409 nếu bấm tay. */
export function canComplete(node: { type: string }): boolean {
  return node.type !== 'EVENT';
}
