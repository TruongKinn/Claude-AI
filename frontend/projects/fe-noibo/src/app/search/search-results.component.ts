import { Component, computed, input, output, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { XnkIconComponent, XnkI18n } from 'shared-ui';
import type { SearchHit } from '../platform/platform.api';
import { groupHits, hitRoute, isSearchable, type SearchFailure } from './search.logic';

/**
 * Danh sách kết quả tìm kiếm, nhóm theo loại. Hiện nhãn phạm vi để người dùng biết kết quả giới hạn ở đâu.
 * Chỉ hiển thị dữ liệu backend trả về; không tự suy ra kết quả nào ngoài phạm vi.
 */
@Component({
  selector: 'xnk-search-results',
  imports: [RouterLink, XnkIconComponent],
  styles: `
    :host {
      display: block;
    }
    .scope {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      margin-bottom: 12px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-xs);
    }
    .scope__chip {
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--xnk-hover);
    }
    .group + .group {
      margin-top: 16px;
    }
    .group__title {
      margin: 0 0 6px;
      font-size: var(--xnk-text-sm);
      font-weight: 600;
      color: var(--xnk-text-muted);
    }
    .hit {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 12px;
      align-items: center;
      padding: 10px 12px;
      border-radius: 6px;
      color: var(--xnk-text);
      text-decoration: none;
    }
    .hit:hover {
      background: var(--xnk-hover);
    }
    .hit:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: -2px;
    }
    .hit__title {
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hit__snippet {
      margin-top: 2px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .hit__status {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-xs);
    }
    .state {
      margin: 0;
      padding: 16px 12px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .state--error {
      color: var(--xnk-status-rejected-fg);
    }
  `,
  template: `
    <div class="scope" [attr.aria-label]="i18n.t('Phạm vi tìm kiếm')">
      <xnk-icon name="shield" />
      <span i18n>{{ i18n.t('Phạm vi của bạn:') }}</span>
      @for (label of scopeText(); track label) {
        <span class="scope__chip">{{ label }}</span>
      }
    </div>

    @if (failure() === 'rate') {
      <p class="state state--error" role="alert" i18n>{{ i18n.t('Bạn tìm kiếm quá nhanh. Đợi vài giây rồi thử lại.') }}</p>
    } @else if (failure() === 'failed') {
      <p class="state state--error" role="alert" i18n>{{ i18n.t('Không tìm kiếm được lúc này. Thử lại sau.') }}</p>
    } @else if (loading()) {
      <p class="state" role="status" i18n>{{ i18n.t('Đang tìm…') }}</p>
    } @else if (!groups().length) {
      @if (isSearchable(query())) {
        <p class="state" i18n>{{ i18n.t('Không có kết quả nào trong phạm vi của bạn.') }}</p>
      } @else {
        <p class="state" i18n>{{ i18n.t('Nhập ít nhất 2 ký tự để tìm kiếm.') }}</p>
      }
    }

    @for (group of groups(); track group.type) {
      <section class="group" [attr.aria-label]="group.label">
        <h3 class="group__title">{{ group.label }} ({{ group.items.length }})</h3>
        @for (hit of group.items; track hit.type + hit.id) {
          <a class="hit" [routerLink]="routeOf(hit)" (click)="picked.emit()">
            <span>
              <span class="hit__title">{{ hit.title }}</span>
              @if (hit.highlights?.length) {
                <span class="hit__snippet">{{ hit.highlights.join(' … ') }}</span>
              }
            </span>
            @if (hit.status) {
              <span class="hit__status">{{ hit.status }}</span>
            }
          </a>
        }
      </section>
    }
  `,
})
export class SearchResultsComponent {
  protected readonly i18n = inject(XnkI18n);
  readonly hits = input<readonly SearchHit[]>([]);
  readonly query = input('');
  readonly loading = input(false);
  readonly failure = input<SearchFailure>(null);
  readonly scopeText = input<readonly string[]>([]);
  /** Phát khi người dùng mở một kết quả (để overlay tự đóng). */
  readonly picked = output<void>();

  readonly groups = computed(() => groupHits(this.hits()));

  routeOf(hit: SearchHit): string {
    return hitRoute(hit);
  }

  isSearchable(value: string): boolean {
    return isSearchable(value);
  }
}
