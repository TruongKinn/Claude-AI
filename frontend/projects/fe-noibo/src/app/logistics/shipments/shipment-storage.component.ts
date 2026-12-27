import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import type { Observable, Subscription } from 'rxjs';
import { AccessContextStore, XnkDatePickerComponent, XnkI18n, XnkMoneyInputDirective, xnkT } from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { LOGISTICS_API } from '../logistics.api';
import type { ContainerItem, FreeTimeBody, ShipmentItem, StorageChargeItem } from '../logistics.models';
import { logisticsErrorMessage } from '../logistics-labels';
import {
  chargeKindLabel,
  chargeStateLabel,
  chargeStateTone,
  daysLeftText,
  freeTimeErrorText,
  milestonesReversed,
  needsGateOutDate,
  toFreeTimeBody,
  toFreeTimeForm,
  toMilestonesBody,
} from './storage-charge.logic';

/**
 * Phí lưu container và lưu bãi trong chi tiết lô hàng đường biển: ngày miễn phí, đơn giá, mốc của từng container
 * và phí ước tính. Sửa cần shipment:manage. Mỗi lúc chỉ mở một ô sửa để lần lưu này không làm cũ ETag của ô kia.
 */
@Component({
  selector: 'xnk-shipment-storage',
  imports: [
    ReactiveFormsModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    XnkDatePickerComponent,
    XnkMoneyInputDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        max-width: 1080px;
        margin-bottom: var(--xnk-space-4);
        padding: var(--xnk-space-4) var(--xnk-space-6);
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
      }
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--xnk-space-3);
        margin-bottom: var(--xnk-space-3);
      }
      h2,
      h3 {
        margin: 0;
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      h3 {
        margin: var(--xnk-space-4) 0 var(--xnk-space-2);
        font-size: var(--xnk-text-base);
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: var(--xnk-space-3) var(--xnk-space-4);
        margin: 0;
      }
      dt,
      label,
      .fld {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      label,
      .fld {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      dd {
        margin: 2px 0 0;
        font-weight: 500;
      }
      .wide {
        grid-column: 1 / -1;
      }
      .bar {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
      }
      .note {
        margin: 0 0 var(--xnk-space-2);
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      .error-text {
        margin: var(--xnk-space-2) 0 0;
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      .scroll {
        overflow-x: auto;
      }
      .hint {
        white-space: normal;
      }
      .num {
        text-align: right;
      }
    `,
  ],
  template: `
    <section class="card" aria-labelledby="storage-title" data-testid="shipment-storage">
      <div class="head">
        <h2 id="storage-title" i18n>{{ i18n.t('Phí lưu container và lưu bãi') }}</h2>
        @if (canEdit()) {
          <button nz-button nzType="default" type="button" (click)="startFreeTime()" i18n>{{ i18n.t('Sửa ngày miễn phí') }}</button>
        }
      </div>

      @if (editing() === 'free-time') {
        <form class="grid" [formGroup]="freeTimeForm" (ngSubmit)="saveFreeTime()">
          <label>
            <span i18n>{{ i18n.t('Số ngày miễn phí tại cảng (DEM)') }}</span>
            <input nz-input formControlName="demurrageFreeDays" inputmode="numeric" maxlength="2" />
          </label>
          <label>
            <span i18n>{{ i18n.t('Đơn giá DEM mỗi container mỗi ngày') }}</span>
            <input nz-input formControlName="demurrageDailyRate" xnkMoney />
          </label>
          <label>
            <span i18n>{{ i18n.t('Số ngày miễn phí ngoài cảng (DET)') }}</span>
            <input nz-input formControlName="detentionFreeDays" inputmode="numeric" maxlength="2" />
          </label>
          <label>
            <span i18n>{{ i18n.t('Đơn giá DET mỗi container mỗi ngày') }}</span>
            <input nz-input formControlName="detentionDailyRate" xnkMoney />
          </label>
          <div class="fld">
            <span i18n>{{ i18n.t('Đồng tiền') }}</span>
            <nz-select formControlName="currency" [nzOptions]="currencyOptions()" nzAllowClear nzShowSearch />
          </div>
          <div class="wide bar">
            <button nz-button nzType="default" type="button" [disabled]="busy()" (click)="cancel()" i18n>{{ i18n.t('Hủy') }}</button>
            <button nz-button nzType="primary" type="submit" [disabled]="busy()" i18n>{{ i18n.t('Lưu ngày miễn phí') }}</button>
          </div>
        </form>
      } @else {
        <dl class="grid">
          <div>
            <dt i18n>{{ i18n.t('Miễn phí tại cảng (DEM)') }}</dt>
            <dd class="xnk-num">{{ freeDaysText(shipment().freeTime?.demurrageFreeDays) }}</dd>
          </div>
          <div>
            <dt i18n>{{ i18n.t('Đơn giá DEM mỗi ngày') }}</dt>
            <dd class="xnk-num">{{ money(shipment().freeTime?.demurrageDailyRate, shipment().freeTime?.currency) }}</dd>
          </div>
          <div>
            <dt i18n>{{ i18n.t('Miễn phí ngoài cảng (DET)') }}</dt>
            <dd class="xnk-num">{{ freeDaysText(shipment().freeTime?.detentionFreeDays) }}</dd>
          </div>
          <div>
            <dt i18n>{{ i18n.t('Đơn giá DET mỗi ngày') }}</dt>
            <dd class="xnk-num">{{ money(shipment().freeTime?.detentionDailyRate, shipment().freeTime?.currency) }}</dd>
          </div>
        </dl>
      }

      @if (error(); as message) {
        <p class="error-text" role="alert">{{ message }}</p>
      }

      <h3 i18n>{{ i18n.t('Mốc của container') }}</h3>
      <div class="scroll">
        <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
          <thead>
            <tr>
              <th scope="col" i18n>{{ i18n.t('Số container') }}</th>
              <th scope="col" i18n>{{ i18n.t('Ngày lấy khỏi cảng') }}</th>
              <th scope="col" i18n>{{ i18n.t('Ngày trả vỏ') }}</th>
              @if (canManage()) {
                <th scope="col"><span class="muted" i18n>{{ i18n.t('Thao tác') }}</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (c of shipment().containers ?? []; track c.id ?? c.containerNo) {
              <tr>
                <td>{{ c.containerNo }}</td>
                @if (c.id && editing() === c.id) {
                  <td><xnk-date-picker [formControl]="gateOut" [ariaLabel]="i18n.t('Ngày lấy khỏi cảng')" /></td>
                  <td><xnk-date-picker [formControl]="emptyReturned" [ariaLabel]="i18n.t('Ngày trả vỏ')" /></td>
                  <td>
                    <button nz-button nzType="default" type="button" [disabled]="busy()" (click)="cancel()" i18n>{{ i18n.t('Hủy') }}</button>
                    <button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="saveMilestones(c.id)" i18n>{{ i18n.t('Lưu mốc') }}</button>
                  </td>
                } @else {
                  <td class="xnk-num">{{ dateText(c.gateOutDate) }}</td>
                  <td class="xnk-num">{{ dateText(c.emptyReturnedDate) }}</td>
                  @if (canManage()) {
                    <td>
                      @if (c.id && canEdit()) {
                        <button nz-button nzType="link" type="button" (click)="startMilestones(c)" i18n>{{ i18n.t('Ghi mốc') }}</button>
                      }
                    </td>
                  }
                }
              </tr>
            } @empty {
              <tr><td [attr.colspan]="canManage() ? 4 : 3" class="state" i18n>{{ i18n.t('Chưa có container.') }}</td></tr>
            }
          </tbody>
        </nz-table>
      </div>

      <h3 i18n>{{ i18n.t('Phí ước tính tới hôm nay') }}</h3>
      <p class="note" i18n>{{ i18n.t('Đây là ước tính theo đơn giá phẳng đã nhập. Hãng tàu có thể tính theo bậc giá khác, hóa đơn của hãng mới là số phải trả.') }}</p>
      @if (chargesError()) {
        <p class="error-text" role="alert" i18n>{{ i18n.t('Không tải được phí lưu ước tính. Thử lại sau.') }}</p>
      } @else {
        <div class="scroll">
          <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
            <thead>
              <tr>
                <th scope="col" i18n>{{ i18n.t('Số container') }}</th>
                <th scope="col" i18n>{{ i18n.t('Loại phí') }}</th>
                <th scope="col" i18n>{{ i18n.t('Tình trạng') }}</th>
                <th scope="col" i18n>{{ i18n.t('Ngày miễn phí cuối') }}</th>
                <th scope="col" i18n>{{ i18n.t('Còn lại') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Số ngày tính phí') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Phí ước tính') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (c of charges(); track c.containerId + c.kind) {
                <tr>
                  <td>{{ c.containerNo }}</td>
                  <td>{{ kindText(c.kind) }}</td>
                  @if (needsGateOut(c, shipment().containers)) {
                    <td><span class="xnk-status xnk-status--pending" i18n>{{ i18n.t('Thiếu ngày lấy khỏi cảng') }}</span></td>
                    <td class="xnk-num">{{ dateText(c.lastFreeDate) }}</td>
                    <td colspan="3" class="hint" i18n>{{ i18n.t('Nhập ngày lấy khỏi cảng của container để tính được phí.') }}</td>
                  } @else {
                    <td><span [class]="'xnk-status xnk-status--' + stateTone(c.state)">{{ stateText(c.state) }}</span></td>
                    <td class="xnk-num">{{ dateText(c.lastFreeDate) }}</td>
                    <td class="xnk-num">{{ daysText(c) }}</td>
                    <td class="num xnk-num">{{ c.chargeableDays }}</td>
                    <td class="num xnk-num">{{ money(c.estimatedAmount, c.currency) }}</td>
                  }
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="state">{{ loading() ? i18n.t('Đang tải…') : i18n.t('Chưa có phí lưu để ước tính.') }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>
      }
    </section>
  `,
})
export class ShipmentStorageComponent implements OnChanges {
  protected readonly i18n = inject(XnkI18n);
  readonly shipment = input.required<ShipmentItem>();
  readonly etag = input.required<string | null>();
  /** Phát sau khi lưu, hoặc khi gặp xung đột phiên bản: trang cha tải lại để có dữ liệu và ETag mới. */
  readonly changed = output<void>();

  private readonly api = inject(LOGISTICS_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  /** ETag lúc mở form: người khác sửa trong lúc nhập thì backend trả 409, không ghi đè thầm lặng. */
  private editEtag: string | null = null;

  readonly charges = signal<StorageChargeItem[]>([]);
  readonly loading = signal(false);
  readonly chargesError = signal(false);
  /** 'free-time', id container đang ghi mốc, hoặc null. */
  readonly editing = signal<string | null>(null);
  /** Vừa lưu hoặc gặp xung đột: khóa sửa tới khi trang cha đưa vào lô hàng và ETag mới. */
  private readonly stale = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly currencyOptions = signal<{ label: string; value: string }[]>([]);
  readonly canManage = computed(() => this.access.user()?.permissions.includes('shipment:manage') ?? false);

  /** Lô đã hủy thì backend từ chối cả ngày miễn phí lẫn mốc container (409). */
  readonly canEdit = computed(
    () => this.canManage() && this.shipment().status !== 'CANCELLED' && this.editing() === null && !this.stale(),
  );

  readonly freeTimeForm = new FormGroup({
    demurrageFreeDays: new FormControl('', { nonNullable: true }),
    demurrageDailyRate: new FormControl('', { nonNullable: true }),
    detentionFreeDays: new FormControl('', { nonNullable: true }),
    detentionDailyRate: new FormControl('', { nonNullable: true }),
    currency: new FormControl<string | null>(''),
  });
  readonly gateOut = new FormControl('', { nonNullable: true });
  readonly emptyReturned = new FormControl('', { nonNullable: true });

  protected readonly kindText = chargeKindLabel;
  protected readonly stateText = chargeStateLabel;
  protected readonly stateTone = chargeStateTone;
  protected readonly daysText = daysLeftText;
  protected readonly needsGateOut = needsGateOutDate;
  protected readonly dateText = formatDate;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['shipment']) {
      this.stale.set(false);
      this.loadCharges();
    }
  }

  startFreeTime(): void {
    const value = toFreeTimeForm(this.shipment().freeTime);
    this.freeTimeForm.reset(value);
    this.editEtag = this.etag();
    this.error.set(null);
    this.editing.set('free-time');
    if (this.currencyOptions().length === 0) {
      // Giữ đồng tiền đang có kể cả khi không tải được danh mục.
      this.currencyOptions.set(value.currency ? [{ label: value.currency, value: value.currency }] : []);
      this.master
        .listCurrencies()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (rows) => this.currencyOptions.set(rows.map((c) => ({ label: c.code, value: c.code }))),
          error: () => this.error.set(xnkT('Không tải được danh sách đồng tiền. Thử lại sau.')),
        });
    }
  }

  saveFreeTime(): void {
    const raw = this.freeTimeForm.getRawValue();
    const result = toFreeTimeBody({ ...raw, currency: raw.currency ?? '' });
    if ('error' in result) {
      this.error.set(freeTimeErrorText(result.error));
      return;
    }
    const etag = this.editEtag;
    if (!etag) {
      return;
    }
    const body: FreeTimeBody = result.body;
    this.run(this.api.setShipmentFreeTime(this.shipment().id, etag, body), xnkT('Đã lưu ngày miễn phí.'));
  }

  startMilestones(c: ContainerItem): void {
    this.gateOut.reset(c.gateOutDate ?? '');
    this.emptyReturned.reset(c.emptyReturnedDate ?? '');
    this.error.set(null);
    this.editing.set(c.id ?? null);
  }

  saveMilestones(containerId: string): void {
    const body = toMilestonesBody(this.gateOut.value, this.emptyReturned.value);
    if (body.emptyReturnedDate !== null && body.gateOutDate === null) {
      this.error.set(xnkT('Nhập ngày lấy khỏi cảng trước khi nhập ngày trả vỏ.'));
      return;
    }
    if (milestonesReversed(body)) {
      this.error.set(xnkT('Ngày trả vỏ không được trước ngày lấy khỏi cảng.'));
      return;
    }
    this.run(
      this.api.setContainerMilestones(this.shipment().id, containerId, body),
      xnkT('Đã lưu mốc của container.'),
    );
  }

  cancel(): void {
    this.error.set(null);
    this.editing.set(null);
  }

  protected freeDaysText(days: number | null | undefined): string {
    return days === null || days === undefined ? '—' : xnkT('{n} ngày', { n: days });
  }

  protected money(amount: string | null | undefined, currency: string | null | undefined): string {
    return amount ? `${formatMoney(amount)} ${currency ?? ''}`.trim() : '—';
  }

  private loadCharges(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api
      .getShipmentStorageCharges(this.shipment().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.charges.set(rows);
          this.chargesError.set(false);
          this.loading.set(false);
        },
        error: () => {
          this.charges.set([]);
          this.chargesError.set(true);
          this.loading.set(false);
        },
      });
  }

  private run(call: Observable<unknown>, done: string): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(null);
        this.stale.set(true);
        this.message.success(done);
        this.changed.emit();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(logisticsErrorMessage(err));
        if ((err as { httpStatus?: number } | null)?.httpStatus === 409) {
          // Đóng form để lần mở sau dùng dữ liệu và ETag mới; thông báo lỗi vẫn hiện.
          this.editing.set(null);
          this.stale.set(true);
          this.changed.emit();
        }
      },
    });
  }
}
