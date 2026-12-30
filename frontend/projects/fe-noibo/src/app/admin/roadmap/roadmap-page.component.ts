import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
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
  Batch,
  batchPrompt,
  matches,
  serviceSummaries,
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

const DETAIL_STYLES = `
  .kpis, .services { display: flex; flex-wrap: wrap; gap: var(--xnk-space-3); margin-bottom: var(--xnk-space-4); }
  .kpi { min-width: 120px; }
  .kpi strong { display: block; font-size: 1.25rem; }
  .service { flex: 1 1 180px; max-width: 320px; text-align: left; align-self: stretch; }
  .service span { display: block; overflow-wrap: anywhere; }
  .link { border: 0; padding: 0; background: none; text-align: left; }
  .tag { display: inline-block; border: 1px solid var(--xnk-rule); border-radius: 999px; padding: 0 8px; margin-left: 4px; font-size: var(--xnk-text-sm); }
  dialog { width: min(820px, 92vw); max-height: 86vh; border: 1px solid var(--xnk-rule); border-radius: 12px;
    background: var(--xnk-paper); color: inherit; }
  dialog::backdrop { background: rgb(0 0 0 / 0.5); }
  pre { white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0; font-size: var(--xnk-text-sm); }
`;

const REFRESH_MS = 15_000;

/** Tiến độ dự án: giai đoạn, đợt, việc chờ duyệt. Tự tải lại mỗi 15 giây để thấy agent cập nhật. */
@Component({
  selector: 'xnk-roadmap-page',
  imports: [TopbarComponent],
  providers: [{ provide: ROADMAP_API, useClass: HttpRoadmapApi }],
  styles: [LIST_PAGE_STYLES, STYLES, DETAIL_STYLES],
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

    @if (items().length) {
      <div class="kpis">
        <div class="box kpi">
          <strong>{{ batchStats().done }}/{{ batchStats().total }}</strong
          >{{ i18n.t('đợt xong') }}
        </div>
        <div class="box kpi">
          <strong>{{ doneCount() }}/{{ items().length }}</strong
          >{{ i18n.t('việc xong') }}
        </div>
        <div class="box kpi">
          <strong>{{ attention().length }}</strong
          >{{ i18n.t('việc cần bạn') }}
        </div>
        <div class="box kpi">
          <strong>{{ agentCount() }}</strong
          >{{ i18n.t('agent đang chạy') }}
        </div>
      </div>

      <h2>{{ i18n.t('Service') }}</h2>
      <div class="services">
        @for (s of services(); track s.name) {
          <button
            type="button"
            class="service"
            [attr.aria-pressed]="service() === s.name"
            (click)="toggleService(s.name)"
          >
            <strong>{{ s.name }}</strong>
            <span class="muted">{{ s.done }}/{{ s.total }}</span>
            @for (item of s.active; track item.code) {
              <span
                ><span class="status" [class]="'status status--' + item.status">{{
                  i18n.t(labels[item.status])
                }}</span
                >{{ item.code }} {{ item.agent }}</span
              >
            } @empty {
              <span class="muted">{{ i18n.t('Không có việc đang mở') }}</span>
            }
          </button>
        }
      </div>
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
        <input
          type="search"
          [attr.aria-label]="i18n.t('Tìm việc, mã việc')"
          [placeholder]="i18n.t('Tìm việc, mã việc')"
          (input)="query.set($any($event.target).value)"
        />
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
            <h3>
              <button type="button" class="link" (click)="open(batch)">
                <strong>{{ batch.name }}</strong> ›
              </button>
            </h3>
            <ul>
              @for (item of batch.items; track item.code) {
                @if (visible(item)) {
                  <li>
                    <span class="status" [class]="'status status--' + item.status">{{
                      i18n.t(labels[item.status])
                    }}</span>
                    <button type="button" class="link" (click)="open(batch)">
                      <strong>{{ item.code }}</strong> {{ item.title }}
                    </button>
                    @for (name of item.services; track name) {
                      <span class="tag">{{ name }}</span>
                    }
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

    <dialog #detail (close)="openedKey.set(null)">
      @if (opened(); as batch) {
        <div class="actions">
          <h3>{{ batch.name }}</h3>
          <button type="button" (click)="detail.close()">{{ i18n.t('Đóng') }}</button>
        </div>
        <ul>
          @for (item of batch.items; track item.code) {
            <li>
              <span class="status" [class]="'status status--' + item.status">{{
                i18n.t(labels[item.status])
              }}</span>
              <strong>{{ item.code }}</strong> {{ item.title }}
              @for (name of item.services; track name) {
                <span class="tag">{{ name }}</span>
              }
              <div class="muted">{{ i18n.t('Agent phụ trách') }}: {{ item.agent || '—' }}</div>
              <div class="muted">
                {{ i18n.t('Tiêu chí nghiệm thu') }}: {{ item.criteria || '—' }}
              </div>
              <div class="muted">{{ i18n.t('Bằng chứng / ghi chú') }}: {{ item.note || '—' }}</div>
              @if (item.files) {
                <details>
                  <summary>{{ i18n.t('File đang sửa') }}</summary>
                  <pre>{{ item.files }}</pre>
                </details>
              }
            </li>
          }
        </ul>
        <h3>{{ i18n.t('Giao cho agent') }}</h3>
        <pre class="box">{{ prompt(batch) }}</pre>
        <button type="button" (click)="copy(batch)">
          {{ i18n.t(copied() ? 'Đã chép' : 'Chép prompt') }}
        </button>
      }
    </dialog>
  `,
})
export class RoadmapPageComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(ROADMAP_API);
  private readonly destroyRef = inject(DestroyRef);

  private readonly detail = viewChild.required<ElementRef<HTMLDialogElement>>('detail');

  readonly service = signal<string | null>(null);
  readonly query = signal('');
  readonly copied = signal(false);
  readonly openedKey = signal<number | null>(null);
  readonly prompt = batchPrompt;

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

  readonly services = computed(() => serviceSummaries(this.items()));
  readonly doneCount = computed(() => this.items().filter((i) => i.status === 'DONE').length);
  readonly agentCount = computed(
    () =>
      new Set(
        this.working()
          .map((i) => i.agent)
          .filter(Boolean),
      ).size,
  );
  private readonly batches = computed(() => this.phases().flatMap((p) => p.batches));
  readonly batchStats = computed(() => ({
    total: this.batches().length,
    done: this.batches().filter((b) => b.items.every((i) => i.status === 'DONE')).length,
  }));
  /** Lấy lại từ dữ liệu mới nhất để popup cũng cập nhật khi tự tải lại. */
  readonly opened = computed(() => this.batches().find((b) => b.no === this.openedKey()));

  visible(item: RoadmapItem): boolean {
    return matches(item, this.filter(), this.service(), this.query());
  }

  toggleService(name: string): void {
    this.service.update((current) => (current === name ? null : name));
  }

  open(batch: Batch): void {
    this.copied.set(false);
    this.openedKey.set(batch.no);
    this.detail().nativeElement.showModal();
  }

  copy(batch: Batch): void {
    void navigator.clipboard.writeText(batchPrompt(batch)).then(() => this.copied.set(true));
  }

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
