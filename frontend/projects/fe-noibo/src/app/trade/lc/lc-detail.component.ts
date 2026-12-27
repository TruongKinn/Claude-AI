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
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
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

/** Chi tiết L/C (/letters-of-credit/:id): thông tin, hạn, lịch sử và các bước chuyển trạng thái. */
@Component({
  selector: 'xnk-lc-detail-page',
  imports: [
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
    <xnk-topbar
      [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Thư tín dụng (L/C)'), lc()?.lcNo ?? '…']"
      [status]="statusInfo()"
    >
      <div xnkActions class="bar">
        @if (canEdit()) {
          <a nz-button nzType="default" [routerLink]="['/letters-of-credit', id(), 'edit']" i18n>{{
            i18n.t('Sửa')
          }}</a>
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

    @if (loadError()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được L/C. Thử lại sau.') }}</p>
    }

    @if (lc(); as l) {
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
            <dt i18n>{{ i18n.t('Giá trị') }}</dt>
            <dd class="xnk-num">{{ money(l.amount) }} {{ l.currency }}</dd>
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
            <dt i18n>{{ i18n.t('Số ngày xuất trình chứng từ') }}</dt>
            <dd class="xnk-num">{{ l.presentationDays }}</dd>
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
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }
  `,
})
export class LcDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có từ route /letters-of-credit/:id. */
  readonly id = input.required<string>();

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
        this.api.changeLetterOfCreditStatus(this.id(), this.etag, to, note || undefined),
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
      const { value, etag } = await firstValueFrom(this.api.getLetterOfCredit(this.id()));
      this.lc.set(value);
      this.etag = etag;
      this.loadError.set(false);
      this.announceDeadline();
    } catch {
      this.loadError.set(true);
    }
  }

  /** Cảnh báo hạn xuất trình bằng thông báo góc màn hình; chỉ báo lại khi trạng thái hạn đổi. */
  private announceDeadline(): void {
    const w = this.warning();
    if (!w) {
      this.announcedDeadline = null;
      return;
    }
    const key = `${this.id()}:${w.overdue ? 'overdue' : 'near'}`;
    if (key === this.announcedDeadline) {
      return;
    }
    this.announcedDeadline = key;
    this.notification.create(w.overdue ? 'error' : 'warning', w.title, w.text, { nzDuration: 0 });
  }
}
