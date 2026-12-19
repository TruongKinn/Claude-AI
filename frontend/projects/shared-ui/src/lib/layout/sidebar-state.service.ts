import { Injectable, computed, signal } from '@angular/core';

/** Khóa localStorage lưu trạng thái thu gọn thanh bên: '1' = thu gọn, '0' = mở rộng. */
export const RAIL_COLLAPSED_STORAGE_KEY = 'xnk.shell.rail-collapsed';

/** Dưới ngưỡng này thanh bên thành thanh trên cùng (xem app-shell). */
const NARROW_QUERY = '(max-width: 900px)';

function readCollapsed(): boolean {
  try {
    return globalThis.localStorage?.getItem(RAIL_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Trạng thái đóng/mở thanh bên, dùng chung giữa khung (app-shell) và các thành phần trong thanh bên
 * (ví dụ chọn chi nhánh) để cùng chuyển sang dạng dải icon hẹp.
 * Chỉ áp dụng trên màn hình rộng: dưới 900px luôn hiện menu đầy đủ, nút ☰ vẫn dùng như cũ.
 */
@Injectable({ providedIn: 'root' })
export class SidebarStateService {
  private readonly _collapsed = signal(readCollapsed());
  private readonly _narrow = signal(false);

  /** Người dùng chọn thu gọn (được nhớ). */
  readonly collapsed = this._collapsed.asReadonly();
  readonly narrow = this._narrow.asReadonly();
  /** Đang hiển thị dạng dải icon: thu gọn và màn hình đủ rộng. */
  readonly iconRail = computed(() => this._collapsed() && !this._narrow());

  constructor() {
    const mql = typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia(NARROW_QUERY) : null;
    if (mql) {
      this._narrow.set(mql.matches);
      mql.addEventListener('change', (event) => this._narrow.set(event.matches));
    }
  }

  toggle(): void {
    this.set(!this._collapsed());
  }

  set(collapsed: boolean): void {
    this._collapsed.set(collapsed);
    try {
      globalThis.localStorage?.setItem(RAIL_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // Không lưu được thì trạng thái chỉ giữ trong phiên này.
    }
  }
}
