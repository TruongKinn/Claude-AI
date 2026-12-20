import { Injectable, effect, signal } from '@angular/core';

const STORAGE_KEY = 'xnk-liquid-glass';

/**
 * Bật/tắt giao diện Liquid Glass cho toàn ứng dụng. Mặc định tắt, lựa chọn được nhớ trong localStorage.
 * Đặt data-liquid-glass trên <html>: styles/_liquid-glass.scss lo phần CSS, XnkLensDirective lo phần khúc xạ.
 */
@Injectable({ providedIn: 'root' })
export class LiquidGlassService {
  readonly enabled = signal<boolean>(readStored());

  constructor() {
    effect(() => {
      const on = this.enabled();
      document.documentElement.dataset['liquidGlass'] = on ? 'on' : 'off';
      try {
        localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
      } catch {
        // Trình duyệt chặn localStorage: vẫn bật/tắt trong phiên hiện tại.
      }
    });
  }

  toggle(): void {
    this.enabled.update((on) => !on);
  }
}

function readStored(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
