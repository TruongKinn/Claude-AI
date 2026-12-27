import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { EN_MESSAGES } from './messages.en';
import { EN_DASHBOARD_MESSAGES } from './messages.dashboard.en';
import { EN_SCREEN_MESSAGES } from './messages.screens.en';
import { EN_UI_MESSAGES } from './messages.ui.en';
import { EN_DOCS_MESSAGES } from './messages.docs.en';
import { EN_FEATURE_MESSAGES } from './messages.features.en';
import { EN_PARTNER_MESSAGES } from './messages.partner.en';

export type UiLocale = 'vi' | 'en';

export const UI_LOCALE_STORAGE_KEY = 'xnk.ui-locale';

function readStoredLocale(): UiLocale {
  try {
    const stored = globalThis.localStorage?.getItem(UI_LOCALE_STORAGE_KEY);
    if (stored === 'vi' || stored === 'en') {
      return stored;
    }
  } catch {
    // Bộ nhớ cục bộ bị chặn (chế độ riêng tư, chính sách trình duyệt): dùng mặc định.
  }
  return 'vi';
}

/** Ngôn ngữ hiện hành, dùng chung cho mọi nơi (template, computed, hàm thuần). */
const localeSignal = signal<UiLocale>(readStoredLocale());

/** Bảng dịch tiếng Anh: khung ứng dụng và các màn hình. Khóa là chuỗi tiếng Việt gốc. */
const EN_DICTIONARY: Readonly<Record<string, string>> = { ...EN_DASHBOARD_MESSAGES, ...EN_MESSAGES, ...EN_SCREEN_MESSAGES, ...EN_UI_MESSAGES, ...EN_DOCS_MESSAGES, ...EN_FEATURE_MESSAGES, ...EN_PARTNER_MESSAGES };

/**
 * Hàm dịch thống nhất của giao diện. Dùng được trong mã TypeScript bất kỳ (kể cả hằng số, hàm thuần):
 *   xnkT('Hợp đồng')                       -> 'Contracts' khi locale là en
 *   xnkT('Chạy job "{name}" ngay?', { name }) -> thay {name} bằng giá trị động
 * Chuỗi chưa có bản dịch trả nguyên văn tiếng Việt. Khóa dịch chỉ tra cứu khi đọc, nên luôn theo ngôn ngữ hiện hành.
 */
export function xnkT(text: string, params?: Readonly<Record<string, string | number>>): string {
  let out = localeSignal() === 'en' && Object.hasOwn(EN_DICTIONARY, text) ? EN_DICTIONARY[text] : text;
  if (params) {
    out = out.replace(/\{(\w+)\}/g, (match, key: string) => (Object.hasOwn(params, key) ? String(params[key]) : match));
  }
  return out;
}

/**
 * Dịch giao diện khi chạy, không cần build riêng cho từng ngôn ngữ.
 * Dùng trong template: {{ i18n.t('Tổng quan') }}. Cùng bảng với xnkT.
 * Lựa chọn được nhớ trong localStorage (khóa xnk.ui-locale) và đặt lang của <html>.
 */
@Injectable({ providedIn: 'root' })
export class XnkI18n {
  private readonly doc = inject(DOCUMENT);
  readonly locale = localeSignal.asReadonly();

  constructor() {
    this.applyDocumentLang(this.locale());
  }

  /** Dịch một chuỗi tiếng Việt gốc. Gọi trong template để tự cập nhật khi đổi ngôn ngữ. */
  t(text: string, params?: Readonly<Record<string, string | number>>): string {
    return xnkT(text, params);
  }

  setLocale(locale: UiLocale): void {
    if (locale === localeSignal()) {
      return;
    }
    localeSignal.set(locale);
    this.applyDocumentLang(locale);
    try {
      globalThis.localStorage?.setItem(UI_LOCALE_STORAGE_KEY, locale);
    } catch {
      // Không lưu được thì lựa chọn chỉ có hiệu lực trong phiên này.
    }
  }

  private applyDocumentLang(locale: UiLocale): void {
    this.doc.documentElement.lang = locale;
  }
}
