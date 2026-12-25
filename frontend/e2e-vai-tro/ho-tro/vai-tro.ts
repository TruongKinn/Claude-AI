import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Quyền của từng vai trò, đọc thẳng từ ma trận mà backend dùng để không bị lệch khi ma trận đổi. */
const MATRIX = join(__dirname, '../../../backend/xnk-common/src/main/resources/authz/permission-matrix.yaml');

export const INTERNAL_ROLES = [
  'GIAM_DOC_XNK',
  'NV_KINH_DOANH',
  'NV_CHUNG_TU',
  'LOGISTICS',
  'THU_KHO',
  'KE_TOAN',
  'HAI_QUAN_XEM',
  'QUAN_TRI',
] as const;

export type InternalRole = (typeof INTERNAL_ROLES)[number];
export type Role = InternalRole | 'DOI_TAC';

function readMatrix(): Map<string, string[]> {
  const roles = new Map<string, string[]>();
  const text = readFileSync(MATRIX, 'utf8');
  let current: string[] | undefined;
  for (const line of text.slice(text.search(/^roles:/m)).split(/\r?\n/)) {
    const role = /^ {2}- code: (\S+)/.exec(line);
    const permission = /^ {6}- (\S+)/.exec(line);
    if (role) roles.set(role[1], (current = []));
    else if (permission) current?.push(permission[1]);
  }
  return roles;
}

const PERMISSIONS = readMatrix();

export function permissionsOf(role: Role): string[] {
  const permissions = PERMISSIONS.get(role);
  if (!permissions?.length) throw new Error(`Không đọc được quyền của ${role} trong permission-matrix.yaml`);
  // notification:read là quyền ngầm định của mọi người dùng đã đăng nhập.
  return [...permissions, 'notification:read'];
}

export function can(role: Role, ...permissions: string[]): boolean {
  const own = permissionsOf(role);
  return permissions.every((p) => own.includes(p));
}

/** Các vai trò nội bộ có đủ (hoặc thiếu) những quyền đã nêu. */
export const rolesWith = (...permissions: string[]): InternalRole[] =>
  INTERNAL_ROLES.filter((r) => can(r, ...permissions));
export const rolesWithout = (...permissions: string[]): InternalRole[] =>
  INTERNAL_ROLES.filter((r) => !can(r, ...permissions));
