import { Injectable, effect, signal } from '@angular/core';

export type XnkTheme = 'dark' | 'light';

const STORAGE_KEY = 'xnk-theme';

/**
 * Giao diện sáng/tối toàn ứng dụng. Mặc định tối; lựa chọn được nhớ trong localStorage.
 * Đặt data-theme trên <html>; token màu ở _theme.scss đổi theo thuộc tính này.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<XnkTheme>(readStored());

  constructor() {
    effect(() => {
      const theme = this.theme();
      document.documentElement.dataset['theme'] = theme;
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        // Trình duyệt chặn localStorage: vẫn đổi giao diện trong phiên hiện tại.
      }
    });
  }

  toggle(): void {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
  }
}

function readStored(): XnkTheme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}
