import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalRef, NZ_MODAL_DATA } from 'ng-zorro-antd/modal';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { firstValueFrom } from 'rxjs';
import {
  AccessContextStore,
  StatusEvent,
  StatusTimelineComponent,
  TopbarComponent,
  XnkI18n,
  xnkT,
} from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import type { LcItem, LcStatus } from '../models';
import { TRADE_API } from '../trade.api';
import {
  formatDate,
  formatMoney,
  lcDeadlineLabel,
  lcStatusLabel,
  lcStatusTone,
  tradeErrorMessage,
} from '../trade-labels';
import {
  LC_TRANSITIONS,
  canEditLc,
  daysLeftText,
  lcDeadlineState,
  lcNoteRequired,
} from './lc.logic';

/** Dữ liệu truyền vào khi mở chi tiết trong popup (danh sách L/C). */
export interface LcDetailModalData {
  id: string;
}

/** Tên nút của từng bước chuyển trạng thái. */
function actionLabel(to: LcStatus): string {
  switch (to) {
    case 'ISSUED':
      return xnkT('Ghi nhận đã phát hành');
    case 'PRESENTED':
      return xnkT('Ghi nhận đã xuất trình');
    case 'DISCREPANT':
      return xnkT('Báo sai biệt');
    case 'ACCEPTED':
      return xnkT('Ghi nhận được chấp nhận');
    case 'PAID':
      return xnkT('Ghi nhận đã thanh toán');
    case 'CANCELLED':
      return xnkT('Hủy L/C');
    case 'DRAFT':
      return lcStatusLabel(to);
  }
}

/**
 * Chi tiết L/C. Dùng hai cách:
 * - Trong popup (mở từ danh sách, id lấy từ NZ_MODAL_DATA): header, KPI, thanh hành động ở footer.
 * - Trang riêng (/letters-of-credit/:id, id lấy từ route): có topbar như trước.
 */
@Component({
  selector: 'xnk-lc-detail-page',
  imports: [
    NgClass,
    ReactiveFormsModule,
    RouterLink,
    NzButtonModule,
    NzInputModule,
    StatusTimelineComponent,
    TopbarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    LIST_PAGE_STYLES,
    `
      .modal-head {
        padding-bottom: var(--xnk-space-4);
      }
      .modal-head__no {
        font-family: var(--xnk-font-mono);
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-bottom: 4px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
      }
      .title-row h2 {
        margin: 0;
        font-size: var(--xnk-text-lg);
        font-weight: 700;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: var(--xnk-text-xs);
        font-weight: 500;
        padding: 2px 10px;
        border-radius: 999px;
        background: var(--xnk-surface-muted);
        color: var(--xnk-text-muted);
      }
      .pill--approved {
        background: var(--xnk-status-approved-bg);
        color: var(--xnk-status-approved-fg);
      }
      .pill--pending {
        background: var(--xnk-status-pending-bg);
        color: var(--xnk-status-pending-fg);
      }
      .pill--rejected {
        background: var(--xnk-status-rejected-bg);
        color: var(--xnk-status-rejected-fg);
      }
      .kpis {
        display: flex;
        gap: var(--xnk-space-3);
        margin-bottom: var(--xnk-space-4);
        flex-wrap: wrap;
      }
      .kpi {
        flex: 1 1 180px;
        padding: var(--xnk-space-3) var(--xnk-space-4);
        border-radius: 10px;
        background: var(--xnk-surface-muted);
      }
      .kpi--bad {
        background: var(--xnk-status-rejected-bg);
      }
      .kpi__value {
        font-size: var(--xnk-text-lg);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .kpi__hint {
        font-size: var(--xnk-text-xs);
        color: var(--xnk-text-muted);
        margin-top: 2px;
      }
      .kpi--bad .kpi__hint,
      .kpi--bad dt {
        color: var(--xnk-status-rejected-fg);
      }
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
      }
      .card__title {
        margin: 0 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-2) var(--xnk-space-4);
        margin: 0;
      }
      dt {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .change {
        margin-bottom: var(--xnk-space-4);
      }
      .bar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      .change .bar {
        margin-top: 8px;
      }
      .modal-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
        margin: var(--xnk-space-4) calc(var(--xnk-space-6) * -1) calc(var(--xnk-space-4) * -1);
        padding: var(--xnk-space-4) var(--xnk-space-6);
        border-top: 1px solid var(--xnk-rule);
        background: var(--xnk-rule-soft);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-xs);
      }
      @media (max-width: 900px) {
        .layout {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    @if (!inModal) {
      <xnk-topbar
        [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Thư tín dụng (L/C)'), lc()?.lcNo ?? '…']"
        [status]="statusInfo()"
      >
        <div xnkActions class="bar">
          @if (canEdit()) {
            <a
              nz-button
              nzType="default"
              [routerLink]="['/letters-of-credit', resolvedId(), 'edit']"
              i18n
              >{{ i18n.t('Sửa') }}</a
            >
          }
          @for (to of nextStatuses(); track to) {
            <button
              nz-button
              type="button"
              [nzType]="to === 'DISCREPANT' ? 'default' : 'primary'"
              [nzDanger]="to === 'CANCELLED'"
              [disabled]="busy()"
              (click)="open(to)"
            >
              {{ actionText(to) }}
            </button>
          }
        </div>
      </xnk-topbar>
    } @else {
      <header class="modal-head">
        <div class="modal-head__no">{{ lc()?.lcNo ?? '…' }}</div>
        <div class="title-row">
          <h2 i18n>{{ i18n.t('Chi tiết L/C') }}</h2>
          @if (statusInfo(); as s) {
            <span class="pill" [ngClass]="'pill--' + s.tone">● {{ s.label }}</span>
          }
        </div>
      </header>
    }

    @if (loadError()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được L/C. Thử lại sau.') }}</p>
    }

    @if (lc(); as l) {
      <div class="kpis">
        <div class="kpi">
          <div class="kpi__value">{{ money(l.amount) }} {{ l.currency }}</div>
          <div class="kpi__hint" i18n>{{ i18n.t('Giá trị') }}</div>
        </div>
        <div class="kpi" [class.kpi--bad]="warning()?.overdue">
          <div class="kpi__hint" i18n>{{ i18n.t('Hạn gần nhất') }}</div>
          <div class="kpi__value xnk-num">{{ date(l.nextDeadline) }}</div>
          <div class="kpi__hint">{{ warning()?.title ?? '' }}</div>
        </div>
        <div class="kpi">
          <div class="kpi__value xnk-num">{{ l.presentationDays }}</div>
          <div class="kpi__hint" i18n>{{ i18n.t('Số ngày xuất trình chứng từ') }}</div>
        </div>
      </div>

      @if (target(); as to) {
        <section class="card change" [attr.aria-label]="actionText(to)">
          <h2 class="card__title">{{ actionText(to) }}</h2>
          <label for="lc-note">{{
            noteRequired() ? i18n.t('Lý do (bắt buộc)') : i18n.t('Ghi chú (không bắt buộc)')
          }}</label>
          <textarea nz-input id="lc-note" [formControl]="note" rows="3" maxlength="1000"></textarea>
          @if (noteError()) {
            <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập lý do.') }}</small>
          }
          <div class="bar">
            <button nz-button nzType="default" type="button" (click)="close()" i18n>
              {{ i18n.t('Đóng') }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="button"
              [nzDanger]="to === 'CANCELLED'"
              [disabled]="busy()"
              (click)="confirm()"
              i18n
            >
              {{ i18n.t('Xác nhận') }}
            </button>
          </div>
        </section>
      }

      <div class="layout">
        <section class="card" aria-labelledby="lc-info">
          <h2 class="card__title" id="lc-info" i18n>{{ i18n.t('Thông tin L/C') }}</h2>
          <dl>
            <dt i18n>{{ i18n.t('Hợp đồng') }}</dt>
            <dd>
              <a class="link" [routerLink]="['/contracts', l.contractId]">{{ l.contractNo }}</a>
            </dd>
            <dt i18n>{{ i18n.t('Đơn hàng') }}</dt>
            <dd>
              @if (l.orderId; as orderId) {
                <a class="link" [routerLink]="['/orders', orderId]" i18n>{{
                  i18n.t('Mở đơn hàng')
                }}</a>
              } @else {
                —
              }
            </dd>
            <dt i18n>{{ i18n.t('Đối tác') }}</dt>
            <dd>{{ partners.name(l.partnerId) }}</dd>
            <dt i18n>{{ i18n.t('Ngân hàng phát hành') }}</dt>
            <dd>{{ l.issuingBank }}</dd>
            <dt i18n>{{ i18n.t('Ngân hàng thông báo') }}</dt>
            <dd>{{ l.advisingBank || '—' }}</dd>
            <dt i18n>{{ i18n.t('Dung sai giá trị (%)') }}</dt>
            <dd class="xnk-num">{{ l.tolerancePercent || '—' }}</dd>
            <dt i18n>{{ i18n.t('Ghi chú') }}</dt>
            <dd>{{ l.note || '—' }}</dd>
          </dl>
        </section>

        <section class="card" aria-labelledby="lc-dates">
          <h2 class="card__title" id="lc-dates" i18n>{{ i18n.t('Các mốc ngày') }}</h2>
          <dl>
            <dt i18n>{{ i18n.t('Ngày phát hành') }}</dt>
            <dd class="xnk-num">{{ date(l.issueDate) }}</dd>
            <dt i18n>{{ i18n.t('Hạn giao hàng') }}</dt>
            <dd class="xnk-num">{{ date(l.latestShipmentDate) }}</dd>
            <dt i18n>{{ i18n.t('Ngày giao hàng thực tế') }}</dt>
            <dd class="xnk-num">{{ date(l.shippedDate) }}</dd>
            <dt i18n>{{ i18n.t('Hạn xuất trình') }}</dt>
            <dd>
              @if (l.presentationDeadline) {
                <span class="xnk-num">{{ date(l.presentationDeadline) }}</span>
              } @else {
                <span class="muted" i18n>{{ i18n.t('Tính được khi có ngày giao hàng') }}</span>
              }
            </dd>
            <dt i18n>{{ i18n.t('Ngày hết hạn L/C') }}</dt>
            <dd class="xnk-num">{{ date(l.expiryDate) }}</dd>
          </dl>
        </section>
      </div>

      <section class="card" aria-labelledby="lc-history">
        <h2 class="card__title" id="lc-history" i18n>{{ i18n.t('Dòng thời gian') }}</h2>
        @if (timeline().length > 0) {
          <xnk-status-timeline [events]="timeline()" [current]="l.status" />
        } @else {
          <p class="muted" i18n>{{ i18n.t('Chưa có lịch sử chuyển trạng thái.') }}</p>
        }
      </section>

      @if (inModal) {
        <footer class="modal-foot">
          @if (nextStatuses().includes('CANCELLED')) {
            <button
              nz-button
              nzDanger
              nzType="default"
              type="button"
              [disabled]="busy()"
              (click)="open('CANCELLED')"
            >
              {{ actionText('CANCELLED') }}
            </button>
          } @else {
            <span></span>
          }
          <div class="bar">
            @if (canEdit()) {
              <button nz-button nzType="default" type="button" (click)="editInPage()" i18n>
                {{ i18n.t('Sửa') }}
              </button>
            }
            @for (to of primaryStatuses(); track to) {
              <button
                nz-button
                nzType="primary"
                type="button"
                [disabled]="busy()"
                (click)="open(to)"
              >
                {{ actionText(to) }}
              </button>
            }
          </div>
        </footer>
      }
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }
  `,
})
export class LcDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có từ route /letters-of-credit/:id. Trong popup để trống và lấy từ NZ_MODAL_DATA. */
  readonly id = input<string>();

  private readonly modalData = inject<LcDetailModalData | null>(NZ_MODAL_DATA, { optional: true });
  private readonly modalRef = inject<NzModalRef | null>(NzModalRef, { optional: true });
  private readonly router = inject(Router);
  /** Mở trong popup: ẩn topbar, hiện header và footer hành động. */
  readonly inModal = this.modalData !== null;
  readonly resolvedId = computed(() => this.id() ?? this.modalData?.id ?? '');

  private readonly api = inject(TRADE_API);
  private readonly access = inject(AccessContextStore);
  private readonly message = inject(NzMessageService);
  private readonly notification = inject(NzNotificationService);
  readonly partners = inject(PartnerDirectory);
  /** Khóa (trạng thái hạn) đã báo, để không báo lặp mỗi lần tải lại sau khi đổi trạng thái L/C. */
  private announcedDeadline: string | null = null;

  readonly lc = signal<LcItem | null>(null);
  readonly loadError = signal(false);
  readonly busy = signal(false);
  /** Trạng thái đích đang chờ xác nhận. */
  readonly target = signal<LcStatus | null>(null);
  readonly noteError = signal(false);
  readonly note = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(1000),
  });
  private etag: string | null = null;

  private readonly canManage = computed(() => this.access.hasPermission('lc:manage'));
  readonly canEdit = computed(() => {
    const l = this.lc();
    return l !== null && this.canManage() && canEditLc(l.status);
  });
  readonly nextStatuses = computed<readonly LcStatus[]>(() => {
    const l = this.lc();
    return l !== null && this.canManage() ? LC_TRANSITIONS[l.status] : [];
  });
  /** Các bước chính trừ hủy (hủy có nút riêng ở góc trái footer). */
  readonly primaryStatuses = computed<readonly LcStatus[]>(() =>
    this.nextStatuses().filter((s) => s !== 'CANCELLED'),
  );
  readonly noteRequired = computed(() => {
    const to = this.target();
    return to !== null && lcNoteRequired(to);
  });
  readonly statusInfo = computed(() => {
    const l = this.lc();
    return l ? { label: lcStatusLabel(l.status), tone: lcStatusTone(l.status) } : null;
  });

  readonly warning = computed(() => {
    const l = this.lc();
    if (!l) {
      return null;
    }
    const state = lcDeadlineState(l);
    if (state !== 'near' && state !== 'overdue') {
      return null;
    }
    const label = l.nextDeadlineType ? lcDeadlineLabel(l.nextDeadlineType) : xnkT('Hạn gần nhất');
    return {
      overdue: state === 'overdue',
      title: `${daysLeftText(l.daysLeft ?? 0)}.`,
      text: `${label}: ${formatDate(l.nextDeadline)}`,
    };
  });

  readonly timeline = computed<StatusEvent[]>(() =>
    (this.lc()?.history ?? []).map((h) => {
      const label = lcStatusLabel(h.toStatus);
      return {
        status: h.toStatus,
        label: h.note ? `${label} · ${h.note}` : label,
        at: h.at,
        actor: h.actorId.slice(0, 8),
      };
    }),
  );

  ngOnInit(): void {
    this.partners.load();
    void this.reload();
  }

  open(to: LcStatus): void {
    this.note.reset('');
    this.noteError.set(false);
    this.target.set(to);
  }

  close(): void {
    this.target.set(null);
  }

  /** Từ popup, chuyển sang trang sửa rồi đóng popup. */
  editInPage(): void {
    this.modalRef?.close();
    void this.router.navigate(['/letters-of-credit', this.resolvedId(), 'edit']);
  }

  async confirm(): Promise<void> {
    const to = this.target();
    if (to === null || this.busy()) {
      return;
    }
    const note = this.note.value.trim();
    if (lcNoteRequired(to) && note === '') {
      this.noteError.set(true);
      return;
    }
    if (!this.etag) {
      this.message.error(tradeErrorMessage(null));
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.api.changeLetterOfCreditStatus(this.resolvedId(), this.etag, to, note || undefined),
      );
      this.message.success(xnkT('Đã cập nhật trạng thái L/C.'));
      this.close();
    } catch (err) {
      this.message.error(tradeErrorMessage(err));
    }
    // Lỗi 409 nghĩa là L/C đã đổi ở server: tải lại; giữ ghi chú đang nhập nếu bước này vẫn còn hợp lệ.
    await this.reload();
    if (!this.nextStatuses().includes(to)) {
      this.close();
    }
    this.busy.set(false);
  }

  actionText(to: LcStatus): string {
    return actionLabel(to);
  }

  money(value: string): string {
    return formatMoney(value);
  }

  date(value: string | null | undefined): string {
    return formatDate(value);
  }

  private async reload(): Promise<void> {
    try {
      const { value, etag } = await firstValueFrom(this.api.getLetterOfCredit(this.resolvedId()));
      this.lc.set(value);
      this.etag = etag;
      this.loadError.set(false);
      this.announceDeadline();
    } catch {
      this.loadError.set(true);
    }
  }

  /** Cảnh báo hạn bằng thông báo góc màn hình; chỉ báo lại khi trạng thái hạn đổi. */
  private announceDeadline(): void {
    const w = this.warning();
    if (!w) {
      this.announcedDeadline = null;
      return;
    }
    const key = `${this.resolvedId()}:${w.overdue ? 'overdue' : 'near'}`;
    if (key === this.announcedDeadline) {
      return;
    }
    this.announcedDeadline = key;
    this.notification.create(w.overdue ? 'error' : 'warning', w.title, w.text, { nzDuration: 0 });
  }
}
