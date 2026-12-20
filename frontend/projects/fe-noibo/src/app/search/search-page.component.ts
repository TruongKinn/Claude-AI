import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { AccessContextStore, TopbarComponent, XnkI18n } from 'shared-ui';
import { WorkingBranchStore } from '../branch/working-branch.store';
import { PLATFORM_API, type SearchHit, type SearchType } from '../platform/platform.api';
import { SearchResultsComponent } from './search-results.component';
import { SEARCH_TYPES, isSearchable, normalizeSearchQuery, scopeLabels, searchFailure, searchTypeLabel, type SearchFailure } from './search.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';

const PAGE_LIMIT = 50;

/**
 * Trang tìm kiếm đầy đủ (/search?q=...). Từ khóa nằm trên URL để tải lại hoặc chia sẻ vẫn giữ kết quả.
 * Đường dẫn cũ của thanh bên không đổi: đây là nơi Enter ở ô tìm kiếm toàn cục đưa tới.
 */
@Component({
  selector: 'xnk-search-page',
  imports: [NzInputModule, NzButtonModule, SearchResultsComponent, TopbarComponent],
  styles: `
    :host {
      display: block;
    }
    .page-title {
      margin: 0 0 var(--xnk-space-4);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .search-row {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
    }
    .field {
      flex: 1 1 auto;
      min-width: 0;
      padding: 8px 12px;
      border: 1px solid var(--xnk-rule);
      border-radius: 6px;
      background: var(--xnk-paper);
      font: inherit;
      font-size: var(--xnk-text-base);
    }
    .field:focus-visible,
    .chip:focus-visible,
    .primary-btn:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: 1px;
    }
    .primary-btn {
      padding: 8px 16px;
      border: 0;
      border-radius: 6px;
      background: var(--xnk-ink);
      color: #ffffff;
      font: inherit;
      cursor: pointer;
    }
    .types {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 16px;
    }
    .chip {
      padding: 4px 12px;
      border: 1px solid var(--xnk-rule);
      border-radius: 999px;
      background: var(--xnk-paper);
      font: inherit;
      font-size: var(--xnk-text-sm);
      cursor: pointer;
    }
    .chip[aria-pressed='true'] {
      background: var(--xnk-ink);
      border-color: var(--xnk-ink);
      color: #ffffff;
    }
    .results {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: 16px;
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Tìm kiếm')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Tìm kiếm') }}</h1>

    <form class="search-row" role="search" (submit)="submit($event)">
      <input
        nz-input
        class="field"
        type="search"
        name="q"
        autocomplete="off"
        [attr.aria-label]="i18n.t('Từ khóa tìm kiếm')"
       i18n-aria-label
        [placeholder]="i18n.t('Mã đơn, số chứng từ, tên đối tác…')"
       i18n-placeholder
        [value]="term()"
        (input)="term.set($any($event.target).value)"
      />
      <button nz-button nzType="primary" type="submit" i18n>{{ i18n.t('Tìm') }}</button>
    </form>

    <div class="types" role="group" [attr.aria-label]="i18n.t('Loại kết quả')" i18n-aria-label>
      @for (type of types; track type) {
        <button type="button" class="chip" [attr.aria-pressed]="selected().includes(type)" (click)="toggleType(type)">
          {{ typeLabel(type) }}
        </button>
      }
    </div>

    <div class="results">
      <xnk-search-results
        [hits]="hits()"
        [query]="activeQuery()"
        [loading]="loading()"
        [failure]="failure()"
        [scopeText]="scopeText()"
      />
    </div>
  `,
})
export class SearchPageComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PLATFORM_API);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly access = inject(AccessContextStore);
  private readonly working = inject(WorkingBranchStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly types: readonly SearchType[] = SEARCH_TYPES;
  readonly term = signal('');
  readonly activeQuery = signal('');
  readonly selected = signal<SearchType[]>([]);
  readonly hits = signal<SearchHit[]>([]);
  readonly loading = signal(false);
  readonly failure = signal<SearchFailure>(null);

  readonly scopeText = computed(() => {
    const branchNames = new Map(this.working.allowed().flatMap((b) => (b.id ? [[b.id, b.name] as const] : [])));
    return scopeLabels(this.access.user()?.scopes, { branchNames, isPartner: this.access.isPartner() });
  });

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(
        map((params) => normalizeSearchQuery(params.get('q') ?? '')),
        switchMap((q) => {
          this.term.set(q);
          this.activeQuery.set(q);
          this.failure.set(null);
          if (!isSearchable(q)) {
            this.hits.set([]);
            return of(null);
          }
          this.loading.set(true);
          return this.api
            .search({ q, types: this.selected().length ? this.selected() : undefined, limit: PAGE_LIMIT })
            .pipe(
              map((page) => page.items),
              catchError((err: { httpStatus?: number }) => {
                this.failure.set(searchFailure(err.httpStatus));
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => {
        this.hits.set(items ?? []);
        this.loading.set(false);
      });
  }

  typeLabel(type: SearchType): string {
    return searchTypeLabel(type);
  }

  toggleType(type: SearchType): void {
    this.selected.update((list) => (list.includes(type) ? list.filter((t) => t !== type) : [...list, type]));
    this.reload();
  }

  submit(event: Event): void {
    event.preventDefault();
    const q = normalizeSearchQuery(this.term());
    void this.router.navigate([], { relativeTo: this.route, queryParams: { q: q || null }, queryParamsHandling: 'merge' });
  }

  /** Chạy lại với bộ lọc loại hiện tại, giữ từ khóa đang có trên URL. */
  private reload(): void {
    const q = this.activeQuery();
    if (!isSearchable(q)) return;
    this.loading.set(true);
    this.api
      .search({ q, types: this.selected().length ? this.selected() : undefined, limit: PAGE_LIMIT })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.hits.set(page.items);
          this.loading.set(false);
        },
        error: (err: { httpStatus?: number }) => {
          this.failure.set(searchFailure(err.httpStatus));
          this.loading.set(false);
        },
      });
  }
}
