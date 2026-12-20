import { Component, DestroyRef, ElementRef, HostListener, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { debounceTime, of, Subject, switchMap, catchError, map } from 'rxjs';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { WorkingBranchStore } from '../branch/working-branch.store';
import { PLATFORM_API, type SearchHit, type SearchType } from '../platform/platform.api';
import { SearchResultsComponent } from './search-results.component';
import { SEARCH_TYPES, isSearchable, normalizeSearchQuery, scopeLabels, searchFailure, searchTypeLabel, type SearchFailure } from './search.logic';
import { NzInputModule } from 'ng-zorro-antd/input';

const DEBOUNCE_MS = 300;
const PREVIEW_LIMIT = 8;

/**
 * Tìm kiếm toàn cục: overlay ô nhập và kết quả xem nhanh; Enter mở trang đầy đủ /search.
 * Mở bằng nút tìm kiếm có sẵn trên thanh bên của shell (aria-label "Tìm kiếm") hoặc Ctrl+K.
 * Chỉ mở khi có quyền report:view (quyền của platform-service /search).
 * Gắn vào nút của shell bằng DOM là tạm thời: shared-ui cần phát sự kiện khi bấm nút đó (xem báo cáo).
 */
@Component({
  selector: 'xnk-global-search',
  imports: [NzInputModule, SearchResultsComponent],
  styles: `
    :host {
      display: inline-flex;
    }
    .panel {
      position: fixed;
      top: 60px;
      left: 252px;
      z-index: 50;
      width: min(560px, calc(100vw - 268px));
      max-height: min(560px, calc(100vh - 80px));
      display: flex;
      flex-direction: column;
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
    }
    .search-form {
      padding: 12px 16px 8px;
      border-bottom: 1px solid var(--xnk-rule);
    }
    .field {
      width: 100%;
      box-sizing: border-box;
      padding: 8px 10px;
      border: 1px solid var(--xnk-rule);
      border-radius: 6px;
      font: inherit;
      font-size: var(--xnk-text-base);
      color: var(--xnk-text);
    }
    .field:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: 0;
    }
    .types {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .chip {
      padding: 3px 10px;
      border: 1px solid var(--xnk-rule);
      border-radius: 999px;
      background: var(--xnk-paper);
      color: var(--xnk-text);
      font: inherit;
      font-size: var(--xnk-text-xs);
      cursor: pointer;
    }
    .chip[aria-pressed='true'] {
      background: var(--xnk-ink);
      border-color: var(--xnk-ink);
      color: #ffffff;
    }
    .results {
      padding: 12px 16px;
      overflow-y: auto;
    }
    .hint {
      margin-top: 8px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-xs);
    }
  `,
  template: `
    @if (open()) {
      <section class="panel" role="dialog" [attr.aria-label]="i18n.t('Tìm kiếm toàn hệ thống')" i18n-aria-label>
        <form class="search-form" role="search" (submit)="submit($event)">
          <input
           #field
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
            (input)="onInput($event)"
          />
          <div class="types" role="group" [attr.aria-label]="i18n.t('Loại kết quả')" i18n-aria-label>
            @for (type of types; track type) {
              <button
                type="button"
                class="chip"
                [attr.aria-pressed]="selected().includes(type)"
                (click)="toggleType(type)"
              >{{ typeLabel(type) }}</button>
            }
          </div>
          <p class="hint" i18n>{{ i18n.t('Enter để xem tất cả kết quả. Esc để đóng.') }}</p>
        </form>
        <div class="results">
          <xnk-search-results
            [hits]="hits()"
            [query]="term()"
            [loading]="loading()"
            [failure]="failure()"
            [scopeText]="scopeText()"
            (picked)="close()"
          />
        </div>
      </section>
    }
  `,
})
export class GlobalSearchComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PLATFORM_API);
  private readonly access = inject(AccessContextStore);
  private readonly working = inject(WorkingBranchStore);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  readonly types: readonly SearchType[] = SEARCH_TYPES;
  readonly open = signal(false);
  readonly term = signal('');
  readonly selected = signal<SearchType[]>([]);
  readonly hits = signal<SearchHit[]>([]);
  readonly loading = signal(false);
  readonly failure = signal<SearchFailure>(null);

  readonly canSearch = computed(() => this.access.hasPermission('report:view'));
  readonly scopeText = computed(() => {
    const branchNames = new Map(this.working.allowed().flatMap((b) => (b.id ? [[b.id, b.name] as const] : [])));
    return scopeLabels(this.access.user()?.scopes, {
      branchNames,
      isPartner: this.access.isPartner(),
    });
  });

  private readonly queries = new Subject<void>();

  constructor() {
    afterNextRender(() => this.bindShellSearchButton(), { injector: this.injector });

    this.queries
      .pipe(
        debounceTime(DEBOUNCE_MS),
        switchMap(() => {
          const q = normalizeSearchQuery(this.term());
          if (!isSearchable(q)) {
            this.loading.set(false);
            this.hits.set([]);
            this.failure.set(null);
            return of(null);
          }
          this.loading.set(true);
          this.failure.set(null);
          return this.api
            .search({ q, types: this.selected().length ? this.selected() : undefined, limit: PREVIEW_LIMIT })
            .pipe(
              map((page) => page.items),
              catchError((err: { httpStatus?: number }) => {
                this.failure.set(searchFailure(err.httpStatus));
                this.hits.set([]);
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => {
        if (items) this.hits.set(items);
        this.loading.set(false);
      });
  }

  /** Nút tìm kiếm của shell chưa có output: gắn trình nghe để mở overlay. Không có nút thì chỉ còn Ctrl+K. */
  private bindShellSearchButton(): void {
    const btn = document.querySelector<HTMLButtonElement>('.xnk-shell__tools button[data-xnk-action="search"]');
    if (!btn) return;
    const onClick = (event: Event) => this.toggle(event);
    btn.addEventListener('click', onClick);
    this.destroyRef.onDestroy(() => btn.removeEventListener('click', onClick));
  }

  typeLabel(type: SearchType): string {
    return searchTypeLabel(type);
  }

  toggle(event: Event): void {
    event.stopPropagation();
    if (this.open()) this.close();
    else this.show();
  }

  show(): void {
    if (!this.canSearch()) return;
    this.open.set(true);
    afterNextRender(() => this.field()?.nativeElement.focus(), { injector: this.injector });
  }

  close(): void {
    this.open.set(false);
  }

  onInput(event: Event): void {
    this.term.set((event.target as HTMLInputElement).value);
    this.queries.next();
  }

  toggleType(type: SearchType): void {
    this.selected.update((list) => (list.includes(type) ? list.filter((t) => t !== type) : [...list, type]));
    this.queries.next();
  }

  /** Enter: mở trang tìm kiếm đầy đủ với cùng từ khóa. Từ khóa quá ngắn thì không chuyển trang. */
  submit(event: Event): void {
    event.preventDefault();
    const q = normalizeSearchQuery(this.term());
    if (!isSearchable(q)) return;
    this.close();
    void this.router.navigate(['/search'], { queryParams: { q } });
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      if (!this.canSearch()) return;
      event.preventDefault();
      if (this.open()) this.close();
      else this.show();
    } else if (event.key === 'Escape' && this.open()) {
      this.close();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }
}
