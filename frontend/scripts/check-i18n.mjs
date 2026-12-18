// Kiểm tra đầy đủ khóa dịch (FR-036): mọi khóa xuất hiện trong messages.vi.xlf hoặc messages.en.xlf
// của từng ứng dụng phải có trong CẢ HAI tệp. Ứng dụng: fe-noibo, fe-doitac.
// Khóa là thuộc tính id của <unit> (do ng extract-i18n sinh ra, id ổn định theo nội dung nguồn).
// Chạy: node frontend/scripts/check-i18n.mjs   (không cần phụ thuộc ngoài)
// Thoát mã 0 khi đủ khóa, mã 1 khi thiếu khóa hoặc có khóa trùng trong một tệp, mã 2 khi không đọc được tệp.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apps = ['fe-noibo', 'fe-doitac'];
const locales = ['vi', 'en'];

let exitCode = 0;

/** Trả về Map id -> số lần xuất hiện. */
function readUnitIds(file) {
  const xml = readFileSync(file, 'utf8');
  const counts = new Map();
  for (const match of xml.matchAll(/<unit\s+id="([^"]+)"/g)) {
    counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  }
  return counts;
}

for (const app of apps) {
  const sets = {};
  for (const locale of locales) {
    const file = join(frontendDir, 'projects', app, 'src', 'locale', `messages.${locale}.xlf`);
    if (!existsSync(file)) {
      console.error(`[LỖI] Thiếu tệp: ${file}`);
      exitCode = 2;
      continue;
    }
    const counts = readUnitIds(file);
    sets[locale] = counts;
    const duplicates = [...counts].filter(([, n]) => n > 1).map(([id]) => id);
    if (duplicates.length > 0) {
      console.error(`[LỖI] ${app}/messages.${locale}.xlf có ${duplicates.length} khóa trùng: ${duplicates.join(', ')}`);
      exitCode = exitCode === 2 ? 2 : 1;
    }
  }
  if (sets.vi === undefined || sets.en === undefined) {
    continue;
  }

  const allKeys = new Set([...sets.vi.keys(), ...sets.en.keys()]);
  const missing = [];
  for (const key of [...allKeys].sort()) {
    for (const locale of locales) {
      if (!sets[locale].has(key)) {
        missing.push({ key, locale });
      }
    }
  }

  if (missing.length === 0) {
    console.log(`[OK] ${app}: ${allKeys.size} khóa, đủ ở cả vi và en.`);
  } else {
    exitCode = exitCode === 2 ? 2 : 1;
    console.error(`[LỖI] ${app}: ${missing.length} thiếu khóa (${allKeys.size} khóa tổng cộng):`);
    for (const { key, locale } of missing) {
      console.error(`  - thiếu trong messages.${locale}.xlf: ${key}`);
    }
  }
}

process.exitCode = exitCode;
