import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { TopbarComponent, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { HttpRoadmapApi, ROADMAP_API } from './roadmap.api';
import {
  RoadmapItem,
  RoadmapStatus,
  STATUSES,
  STATUS_LABELS,
  currentPhaseNo,
  groupPhases,
  needsAttention,
} from './roadmap.logic';

const STYLES = `
  .phases, .filters, .batches, .actions { display: flex; flex-wrap: wrap; gap: var(--xnk-space-3); }
  .phases, .filters { margin-bottom: var(--xnk-space-4); }
  button { font: inherit; border: 1px solid var(--xnk-rule); border-radius: 8px; background: var(--xnk-paper);
    color: inherit; padding: 6px 12px; cursor: pointer; }
  button[aria-pressed='true'] { border-color: var(--xnk-harbor); box-shadow: 0 0 0 1px var(--xnk-harbor); }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  .phase { min-width: 220px; text-align: left; }
  progress { width: 100%; }
  .batch, .box { border: 1px solid var(--xnk-rule); border-radius: 8px; padding: var(--xnk-space-3); background: var(--xnk-paper); }
  .batch { flex: 1 1 260px; }
  .page-title, h2, h3 { color: inherit; }
  h2 { font-size: 1rem; margin: var(--xnk-space-4) 0 var(--xnk-space-3); }
  h3 { font-size: 0.95rem; margin: 0 0 var(--xnk-space-3); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 6px 0; border-top: 1px solid var(--xnk-rule); overflow-wrap: anywhere; }
  .status { display: inline-block; font-size: var(--xnk-text-sm); font-weight: 600; margin-right: 6px; }
  .status--DONE { color: var(--xnk-status-approved-fg); }
  .status--BLOCKED, .status--REVIEW { color: var(--xnk-status-rejected-fg); }
  .muted { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  input { font: inherit; background: var(--xnk-paper); color: inherit; flex: 1 1 200px; border: 1px solid var(--xnk-rule); border-radius: 8px; padding: 6px 10px; }
`;

const REFRESH_MS = 15_000;

/** Tiến độ dự án: giai đoạn, đợt, việc chờ duyệt. Tự tải lại mỗi 15 giây để thấy agent cập nhật. */
@Component({
  selector: 'xnk-roadmap-page',
  imports: [TopbarComponent],
  providers: [{ provide: ROADMAP_API, useClass: HttpRoadmapApi }],
  styles: [LIST_PAGE_STYLES, STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Quản trị', 'Tiến độ dự án']" />
    <h1 class="page-title">{{ i18n.t('Tiến độ dự án') }}</h1>

    @if (error(); as message) {
      <p role="alert" class="status--BLOCKED">{{ i18n.t(message) }}</p>
    }
    @if (loaded() && !phases().length) {
      <p class="muted">
        {{ i18n.t('Chưa có kế hoạch. Nạp bằng lệnh: node scripts/roadmap.mjs push') }}
      </p>
    }

    <div class="phases">
      @for (p of phases(); track p.no) {
        <button
          type="button"
          class="phase"
          [attr.aria-pressed]="p.no === phase()?.no"
          (click)="selected.set(p.no)"
        >
          <strong>{{ p.name }}</strong>
          <progress [value]="p.done" [max]="p.total"></progress>
          <span class="muted">{{ p.done }}/{{ p.total }}</span>
        </button>
      }
    </div>

    @if (phase(); as current) {
      <div class="filters">
        <button type="button" [attr.aria-pressed]="!filter()" (click)="filter.set(null)">
          {{ i18n.t('Tất cả') }}
        </button>
        @for (s of statuses; track s) {
          <button type="button" [attr.aria-pressed]="filter() === s" (click)="filter.set(s)">
            {{ i18n.t(labels[s]) }}
          </button>
        }
      </div>

      <div class="batches">
        @for (batch of current.batches; track batch.no) {
          <section class="batch">
            <h3>{{ batch.name }}</h3>
            <ul>
              @for (item of batch.items; track item.code) {
                @if (!filter() || item.status === filter()) {
                  <li>
                    <span class="status" [class]="'status status--' + item.status">{{
                      i18n.t(labels[item.status])
                    }}</span>
                    <strong>{{ item.code }}</strong> {{ item.title }}
                  </li>
                }
              }
            </ul>
          </section>
        }
      </div>
    }

    @if (attention().length) {
      <h2>{{ i18n.t('Việc cần bạn làm') }}</h2>
      <ul class="box">
        @for (item of attention(); track item.code) {
          <li>
            <span class="status" [class]="'status status--' + item.status">{{
              i18n.t(labels[item.status])
            }}</span>
            <strong>{{ item.code }}</strong> {{ item.title }}
            <div class="muted">{{ item.agent }} · {{ item.note }}</div>
            @if (item.status === 'REVIEW') {
              <div class="actions">
                <input
                  #comment
                  (input)="(0)"
                  [attr.aria-label]="i18n.t('Lý do trả lại')"
                  [placeholder]="i18n.t('Lý do trả lại')"
                  maxlength="2000"
                />
                <button type="button" [disabled]="busy()" (click)="review(item, true, '')">
                  {{ i18n.t('Duyệt') }}
                </button>
                <button
                  type="button"
                  [disabled]="busy() || !comment.value.trim()"
                  (click)="review(item, false, comment.value.trim())"
                >
                  {{ i18n.t('Trả lại') }}
                </button>
              </div>
            }
          </li>
        }
      </ul>
    }

    @if (working().length) {
      <h2>{{ i18n.t('Agent đang làm gì') }}</h2>
      <ul class="box">
        @for (item of working(); track item.code) {
          <li>
            <strong>{{ item.agent || '—' }}</strong> · {{ item.code }} {{ item.title }}
          </li>
        }
      </ul>
    }
  `,
})
export class RoadmapPageComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(ROADMAP_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly statuses = STATUSES;
  readonly labels = STATUS_LABELS;

  readonly items = signal<RoadmapItem[]>([]);
  readonly loaded = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly selected = signal<number | null>(null);
  readonly filter = signal<RoadmapStatus | null>(null);

  readonly phases = computed(() => groupPhases(this.items()));
  readonly phase = computed(() => {
    const phases = this.phases();
    return (
      phases.find((p) => p.no === this.selected()) ??
      phases.find((p) => p.no === currentPhaseNo(phases))
    );
  });
  readonly attention = computed(() => needsAttention(this.items()));
  readonly working = computed(() => this.items().filter((i) => i.status === 'IN_PROGRESS'));

  ngOnInit(): void {
    this.load();
    interval(REFRESH_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
  }

  review(item: RoadmapItem, approve: boolean, comment: string): void {
    this.busy.set(true);
    this.api
      .review(item.code, approve, comment)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.load();
        },
        error: () => {
          this.busy.set(false);
          this.error.set('Không lưu được quyết định. Tải lại trang rồi thử lại.');
        },
      });
  }

  private load(): void {
    this.api
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.items.set(items);
          this.loaded.set(true);
          this.error.set(null);
        },
        error: () => this.error.set('Không tải được tiến độ dự án.'),
      });
  }
}
