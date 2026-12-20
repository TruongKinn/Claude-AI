import { DestroyRef, Directive, ElementRef, InjectionToken, effect, inject } from '@angular/core';
import type { LiquidGlLens, LiquidGlOptions } from 'liquid-gl';
import { ThemeService } from '../layout/theme.service';
import { LiquidGlassService } from './liquid-glass.service';

export type LiquidGlFactory = (options: LiquidGlOptions) => LiquidGlLens | LiquidGlLens[] | undefined;

/** Nạp liquid-gl khi cần (khoảng 300 KB), người không bật hiệu ứng thì không phải tải. */
export const LIQUID_GL_LOADER = new InjectionToken<() => Promise<LiquidGlFactory>>('LIQUID_GL_LOADER', {
  providedIn: 'root',
  factory: () => () => import('liquid-gl').then((m) => m.default),
});

/** Vùng nội dung cuộn phía dưới kính, được chụp lại để khúc xạ. */
const SNAPSHOT_SELECTOR = '.xnk-shell__content';
/** Gộp các thay đổi dồn dập (nạp bảng, đổi trang) thành một lần chụp. */
const RECAPTURE_DELAY_MS = 150;
const READY_CLASS = 'xnk-lens--on';

let nextId = 0;

/**
 * Lớp nền kính khúc xạ (liquid-gl). Đặt trên một phần tử RỖNG nằm sau nội dung, không đặt lên chính
 * thanh công cụ hay menu: thư viện gán pointer-events: none cho phần tử kính nên nút bên trong sẽ không bấm được.
 *
 * <header data-liquid-ignore><div class="xnk-lens" xnkLens aria-hidden="true"></div> ...nội dung... </header>
 *
 * Chưa tải xong, hoặc máy không có WebGPU/WebGL, thì kính CSS trong _liquid-glass.scss vẫn hiển thị.
 */
@Directive({ selector: '[xnkLens]' })
export class XnkLensDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly glass = inject(LiquidGlassService);
  private readonly theme = inject(ThemeService);
  private readonly load = inject(LIQUID_GL_LOADER);

  private lens: LiquidGlLens | null = null;
  private observer: MutationObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Tăng mỗi lần dựng/gỡ, để bỏ kết quả tải về muộn. */
  private generation = 0;

  constructor() {
    effect(() => {
      const on = this.glass.enabled();
      const dark = this.theme.theme() === 'dark';
      this.teardown();
      if (on) {
        void this.setup(dark);
      }
    });
    inject(DestroyRef).onDestroy(() => this.teardown());
  }

  private async setup(dark: boolean): Promise<void> {
    const generation = this.generation;
    try {
      const create = await this.load();
      const content = this.host.closest<HTMLElement>(SNAPSHOT_SELECTOR);
      // Không có vùng nội dung: thanh tiêu đề đang nằm trong modal, không có gì cuộn phía dưới.
      if (generation !== this.generation || !content) {
        return;
      }
      this.host.id ||= `xnk-lens-${nextId++}`;
      const result = create({
        target: `#${this.host.id}`,
        snapshot: SNAPSHOT_SELECTOR,
        resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
        refraction: 0.02,
        bevelDepth: 0.1,
        bevelWidth: 0.12,
        frost: 2,
        shadow: false,
        specular: false,
        tint: dark ? 'rgba(48, 48, 68, 0.62)' : 'rgba(255, 255, 255, 0.62)',
        on: {
          init: () => {
            if (generation === this.generation) {
              this.host.classList.add(READY_CLASS);
            }
          },
        },
      });
      this.lens = (Array.isArray(result) ? result[0] : result) ?? null;
      this.watch(content);
    } catch {
      // Không tải được thư viện: giữ kính CSS.
    }
  }

  /** liquid-gl chỉ tự chụp lại khi kích thước đổi; dữ liệu đổi mà cùng chiều cao thì phải gọi. */
  private watch(content: HTMLElement): void {
    this.observer = new MutationObserver((records) => {
      const changed = records.some((r) => {
        const el = r.target instanceof Element ? r.target : r.target.parentElement;
        return !el?.closest('[data-liquid-ignore]');
      });
      if (!changed) {
        return;
      }
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.lens?.renderer?.captureSnapshot(), RECAPTURE_DELAY_MS);
    });
    this.observer.observe(content, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  private teardown(): void {
    this.generation++;
    clearTimeout(this.timer);
    this.observer?.disconnect();
    this.observer = null;
    this.host.classList.remove(READY_CLASS);
    this.lens?.destroy();
    this.lens = null;
  }
}
