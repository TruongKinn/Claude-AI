import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN_DASHBOARD_MESSAGES } from './messages.dashboard.en';
import { EN_MESSAGES } from './messages.en';
import { EN_SCREEN_MESSAGES } from './messages.screens.en';
import { EN_UI_MESSAGES } from './messages.ui.en';
import { EN_DOCS_MESSAGES } from './messages.docs.en';
import { EN_FEATURE_MESSAGES } from './messages.features.en';
import { EN_PARTNER_MESSAGES } from './messages.partner.en';
import { xnkT } from './xnk-i18n';

const VI_CHARS = /[À-ỹĐđ]/;
const SRC_ROOT = join(process.cwd(), 'projects'); // vitest chạy từ thư mục frontend
const SCAN_DIRS = ['fe-noibo/src', 'fe-doitac/src', 'shared-ui/src'].map((d) => join(SRC_ROOT, d));
// Phạm vi loại trừ: dữ liệu mẫu (fixture, dummy) và mã sinh tự động. Phần còn lại phải có bản dịch.
const EXCLUDE = /(\.spec\.ts$|\/i18n\/|fixture|dummy|generated)/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|html)$/.test(name) && !EXCLUDE.test(relative(SRC_ROOT, p).split(sep).join('/')) ? [p] : [];
  });
}

const DICT: Record<string, string> = { ...EN_DASHBOARD_MESSAGES, ...EN_MESSAGES, ...EN_SCREEN_MESSAGES, ...EN_UI_MESSAGES, ...EN_DOCS_MESSAGES, ...EN_FEATURE_MESSAGES, ...EN_PARTNER_MESSAGES };
const unescapeTs = (s: string) => s.replace(/\\(.)/g, (_m, c: string) => (c === 'n' ? '\n' : c));

describe('XnkI18n: bảng dịch', () => {
  it('mọi khóa đang dùng trong mã nguồn đều có bản dịch tiếng Anh', () => {
    const used = new Set<string>();
    for (const file of SCAN_DIRS.flatMap(sourceFiles)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(?:xnkT|i18n\.t)\(\s*'((?:[^'\\]|\\.)*)'/g)) used.add(unescapeTs(m[1]));
    }
    expect(used.size).toBeGreaterThan(500);
    const missing = [...used].filter((k) => !Object.hasOwn(DICT, k));
    expect(missing).toEqual([]);
  });

  it('mọi bản dịch tiếng Anh không rỗng và không còn dấu tiếng Việt', () => {
    const bad = Object.entries(DICT).filter(([, v]) => !v.trim() || VI_CHARS.test(v));
    expect(bad).toEqual([]);
  });

  it('chuỗi tiếng Việt không có bản dịch vẫn được giữ nguyên', () => {
    expect(xnkT('Chuỗi không có trong bảng')).toBe('Chuỗi không có trong bảng');
  });
});

describe('xnkT: hàm dịch dùng chung', () => {
  it('trả tiếng Việt khi locale là vi (mặc định)', () => {
    localStorage.removeItem('xnk.ui-locale');
    expect(xnkT('Hợp đồng')).toBe('Hợp đồng');
  });

  it('thay tham số {tên} giữ nguyên giá trị động', () => {
    expect(xnkT('Số lượng: {n} lần', { n: 3 })).toBe('Số lượng: 3 lần');
  });
});
