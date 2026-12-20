import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { XnkI18n } from '../i18n/xnk-i18n';
import { XnkIconComponent } from './xnk-icon.component';
import { SidebarStateService } from './sidebar-state.service';

export interface BranchOption {
  id: string;
  name: string;
  /** Mã ngắn hiển thị dạng chip, ví dụ HCM. Thiếu thì lấy 3 ký tự đầu của tên. */
  code?: string;
}

/**
 * Chọn chi nhánh đang làm việc, đặt ở đầu thanh bên.
 * - Thẻ gồm chip mã chi nhánh, tên đầy đủ một dòng (cắt bằng dấu ..., có tooltip) và mũi tên mở menu nổi.
 * - Chỉ có một chi nhánh: hiển thị tĩnh, không mũi tên, không mở menu.
 * - Thanh bên thu gọn: chỉ còn chip mã, tên đầy đủ hiện trong tooltip và menu nổi bên phải.
 * Danh sách chi nhánh lấy từ quyền và phạm vi của người dùng (scopes.branchIds).
 */
@Component({
  selector: 'xnk-branch-switcher',
  imports: [NgbTooltip, XnkIconComponent],
  host: {
    class: 'xnk-branch',
    '[class.is-static]': 'isStatic()',
    '[class.is-compact]': 'compact()',
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'close()',
  },
  template: `
    @if (current(); as current) {
      <div class="xnk-branch__wrap">
        @if (!compact()) {
          <span class="xnk-branch__label">{{ i18n.t('Chi nhánh làm việc') }}</span>
        }

        @if (isStatic()) {
          <div class="xnk-branch__card" [ngbTooltip]="current.name" [attr.aria-label]="i18n.t('Chi nhánh làm việc') + ': ' + current.name">
            @if (compact()) {
              <span class="xnk-branch__code" aria-hidden="true">{{ codeOf(current) }}</span>
            } @else {
              <span class="xnk-branch__chip" aria-hidden="true">{{ codeOf(current) }}</span>
              <span class="xnk-branch__name">{{ current.name }}</span>
            }
          </div>
        } @else {
          <button
            type="button"
            class="xnk-branch__card"
            aria-haspopup="listbox"
            [attr.aria-expanded]="open()"
            [attr.aria-label]="i18n.t('Chi nhánh làm việc') + ': ' + current.name"
            [ngbTooltip]="current.name"
            (click)="toggle()"
          >
            @if (compact()) {
              <span class="xnk-branch__code" aria-hidden="true">{{ codeOf(current) }}</span>
            } @else {
              <span class="xnk-branch__chip" aria-hidden="true">{{ codeOf(current) }}</span>
              <span class="xnk-branch__name">{{ current.name }}</span>
              <xnk-icon class="xnk-branch__chevron" name="chevron-down" />
            }
          </button>

          @if (open()) {
            <ul class="xnk-branch__menu" role="listbox" [attr.aria-label]="i18n.t('Chi nhánh làm việc')">
              @for (option of options(); track option.value) {
                <li role="none">
                  <button
                    type="button"
                    role="option"
                    class="xnk-branch__option"
                    [class.is-selected]="option.value === current.id"
                    [attr.aria-selected]="option.value === current.id"
                    [ngbTooltip]="option.label"
                    (click)="choose(option.value)"
                  >
                    <span class="xnk-branch__chip" aria-hidden="true">{{ option.code }}</span>
                    <span class="xnk-branch__option-name">{{ option.label }}</span>
                    @if (option.value === current.id) {
                      <xnk-icon class="xnk-branch__check" name="check" />
                    }
                  </button>
                </li>
              }
            </ul>
          }
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .xnk-branch__wrap {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .xnk-branch__label {
      padding: 0 2px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--xnk-text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .xnk-branch__card {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-width: 0;
      height: 36px;
      margin: 0;
      padding: 0 8px 0 6px;
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      background: var(--xnk-paper);
      color: var(--xnk-text);
      font: inherit;
      font-size: var(--xnk-text-sm);
      text-align: left;
      box-sizing: border-box;
      cursor: pointer;
      transition: background-color 150ms ease, border-color 150ms ease;

      &:hover {
        background: var(--xnk-hover);
        border-color: var(--xnk-rule);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: 1px;
      }

      &[aria-expanded='true'] {
        border-color: var(--xnk-focus);
      }
    }

    .xnk-branch.is-static .xnk-branch__card {
      cursor: default;
      background: var(--xnk-paper);
      border-color: var(--xnk-rule);
    }

    .xnk-branch__chip {
      flex: none;
      min-width: 36px;
      padding: 2px 6px;
      border-radius: 5px;
      background: var(--xnk-ink);
      color: #ffffff;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      line-height: 1.3;
      text-align: center;
    }

    .xnk-branch__name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 500;
    }

    .xnk-branch__chevron {
      flex: none;
      width: 14px;
      height: 14px;
      color: var(--xnk-text-muted);
    }

    .xnk-branch__menu {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      z-index: 50;
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      padding: 4px;
      list-style: none;
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
    }

    .xnk-branch__option {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-height: 34px;
      margin: 0;
      padding: 4px 6px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--xnk-text);
      font: inherit;
      font-size: var(--xnk-text-sm);
      text-align: left;
      cursor: pointer;

      &:hover {
        background: var(--xnk-hover);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: -2px;
      }

      &.is-selected {
        background: var(--xnk-selected);
        font-weight: 600;
      }
    }

    .xnk-branch__option-name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xnk-branch__check {
      flex: none;
      width: 14px;
      height: 14px;
      color: var(--xnk-focus);
    }

    /* Thu gọn: chỉ còn chip; menu mở sang bên phải thanh bên */
    /* Thu gọn: ẩn hẳn; mở rộng menu để đổi chi nhánh */
    :host(.is-compact) {
      display: none;
    }

    .xnk-branch.is-compact .xnk-branch__wrap {
      align-items: center;
    }

    .xnk-branch.is-compact .xnk-branch__card {
      justify-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      background: transparent;
      color: var(--xnk-text-muted);
    }

    .xnk-branch.is-compact .xnk-branch__card:hover {
      background: var(--xnk-hover);
      color: var(--xnk-text);
    }

    .xnk-branch__code {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }

    .xnk-branch.is-compact .xnk-branch__chip {
      min-width: 0;
      padding: 2px 4px;
      font-size: 10px;
    }

    .xnk-branch.is-compact .xnk-branch__menu {
      top: 0;
      left: calc(100% + 8px);
      right: auto;
      width: 240px;
    }

    @media (prefers-reduced-motion: reduce) {
      .xnk-branch__card {
        transition: none;
      }
    }
  `,
})
export class BranchSwitcherComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly sidebar = inject(SidebarStateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly branches = input<readonly BranchOption[]>([]);
  readonly value = input<string | null>(null);
  readonly branchChange = output<string>();

  protected readonly open = signal(false);
  /** Thanh bên thu gọn thành dải icon. */
  protected readonly compact = this.sidebar.iconRail;

  protected readonly options = computed(() =>
    this.branches().map((b) => ({ value: b.id, label: b.name, code: this.codeOf(b) })),
  );
  /** Chi nhánh đang chọn; không khớp thì lấy chi nhánh đầu tiên. */
  protected readonly current = computed<BranchOption | null>(() => {
    const list = this.branches();
    return list.find((b) => b.id === this.value()) ?? list[0] ?? null;
  });
  /** Chỉ một lựa chọn: hiển thị tĩnh. */
  protected readonly isStatic = computed(() => this.branches().length < 2);

  protected codeOf(branch: BranchOption): string {
    return (branch.code ?? branch.name.slice(0, 3)).toUpperCase();
  }

  protected toggle(): void {
    this.open.update((v) => !v);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected choose(id: string): void {
    this.open.set(false);
    if (id !== this.current()?.id) {
      this.branchChange.emit(id);
    }
  }

  /** Bấm ra ngoài thì đóng menu. */
  protected onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}
