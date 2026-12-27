import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalRef, NzModalService, NZ_MODAL_DATA } from 'ng-zorro-antd/modal';
import { Observable, firstValueFrom } from 'rxjs';
import {
  AccessContextStore,
  HasPermissionDirective,
  TopbarComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { WorkingBranchStore } from '../../branch/working-branch.store';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { TRADE_API } from '../trade.api';
import type { ContractItem, OrderItem } from '../models';
import { contractActions } from '../trade.logic';
import type { ContractActions } from '../trade.logic';
import {
  contractStatusLabel,
  contractStatusTone,
  directionLabel,
  formatDate,
  formatMoney,
  orderStatusLabel,
  orderStatusTone,
  tradeErrorMessage,
} from '../trade-labels';
import { paymentTermsSummary } from './payment-terms.logic';
import { NzTableModule } from 'ng-zorro-antd/table';

/** Dữ liệu truyền vào khi mở chi tiết hợp đồng trong popup (danh sách hợp đồng). */
export interface ContractDetailModalData {
  id: string;
}

/**
 * Chi tiết hợp đồng. Dùng hai cách:
 * - Trong popup (mở từ danh sách, id lấy từ NZ_MODAL_DATA): header, thanh hành động ở footer.
 * - Trang riêng (/contracts/:id, id lấy từ route): có topbar như trước.
 * Nút hiện theo trạng thái và vai trò (contractActions). Người nộp không tự duyệt được.
 * Ngưỡng Giám đốc XNK và người nộp báo bằng thông báo góc màn hình (showStatusNotice); backend vẫn kiểm tra khi duyệt.
 */
@Component({
  selector: 'xnk-contract-detail-page',
  imports: [
    NgTemplateOutlet,
    NzTableModule,
    ReactiveFormsModule,
    RouterLink,
    TopbarComponent,
    HasPermissionDirective,
    NzButtonModule,
    NzInputModule,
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
      .modal-head__sub {
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-top: 4px;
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
      .notice {
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .reject {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-bottom: var(--xnk-space-4);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-xs);
      }
      .bar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      .bar .ghost-btn,
      .bar .primary-btn {
        display: inline-block;
      }
      .modal-foot {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
        margin: var(--xnk-space-4) calc(var(--xnk-space-6) * -1) calc(var(--xnk-space-4) * -1);
        padding: var(--xnk-space-4) var(--xnk-space-6);
        border-top: 1px solid var(--xnk-rule);
        background: var(--xnk-rule-soft);
      }
      @media (max-width: 900px) {
        .layout {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    <ng-template #actionButtons>
      @if (actions().canEdit) {
        <a
          nz-button
          nzType="default"
          [routerLink]="['/contracts', resolvedId(), 'edit']"
          (click)="leaveModal()"
          i18n
          >{{ i18n.t('Sửa') }}</a
        >
      }
      @if (actions().canSubmit) {
        <button
          nz-button
          nzType="primary"
          type="button"
          [disabled]="busy()"
          (click)="submit()"
          i18n
        >
          {{ i18n.t('Nộp duyệt') }}
        </button>
      }
      @if (actions().canApprove) {
        <button
          nz-button
          nzType="primary"
          type="button"
          [disabled]="busy()"
          (click)="confirmApprove()"
          i18n
        >
          {{ i18n.t('Duyệt') }}
        </button>
      }
      @if (actions().canReject) {
        <button
          nz-button
          nzType="default"
          type="button"
          [disabled]="busy()"
          (click)="toggleReject()"
          i18n
        >
          {{ i18n.t('Từ chối') }}
        </button>
      }
      @if (actions().canCancel) {
        <button
          nz-button
          nzType="primary"
          nzDanger
          type="button"
          [disabled]="busy()"
          (click)="confirmCancel()"
          i18n
        >
          {{ i18n.t('Hủy hợp đồng') }}
        </button>
      }
      @if (canCreateOrder()) {
        <a
          nz-button
          nzType="default"
          *xnkHasPermission="'order:create'"
          routerLink="/orders/new"
          [queryParams]="orderQueryParams()"
          (click)="leaveModal()"
          i18n
          >{{ i18n.t('Tạo đơn hàng') }}</a
        >
      }
    </ng-template>

    @if (!inModal) {
      <xnk-topbar
        [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Hợp đồng'), contract()?.no ?? '…']"
        [status]="statusInfo()"
      >
        <div xnkActions class="bar">
          <ng-container *ngTemplateOutlet="actionButtons" />
        </div>
      </xnk-topbar>
    } @else {
      <header class="modal-head">
        <div class="modal-head__no">{{ contract()?.no ?? '…' }}</div>
        <div class="title-row">
          <h2 i18n>{{ i18n.t('Chi tiết hợp đồng') }}</h2>
          @if (statusInfo(); as s) {
            <span class="xnk-status" [class]="'xnk-status xnk-status--' + s.tone">{{
              s.label
            }}</span>
          }
        </div>
        @if (contract(); as c) {
          <div class="modal-head__sub">{{ partnerName() }} · {{ amount(c) }}</div>
        }
      </header>
    }

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được hợp đồng. Thử lại sau.') }}
      </p>
    }

    @if (contract(); as c) {
      @if (rejectOpen()) {
        <section class="card reject" [attr.aria-label]="i18n.t('Lý do từ chối')">
          <label for="reject-reason" i18n>{{ i18n.t('Lý do từ chối') }}</label>
          <textarea
            nz-input
            id="reject-reason"
            [formControl]="rejectReason"
            rows="3"
            maxlength="1000"
          ></textarea>
          @if (rejectReason.touched && rejectReason.invalid) {
            <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập lý do từ chối.') }}</small>
          }
          <div class="bar">
            <button nz-button nzType="default" type="button" (click)="toggleReject()" i18n>
              {{ i18n.t('Đóng') }}
            </button>
            <button
              nz-button
              nzType="primary"
              nzDanger
              type="button"
              [disabled]="busy()"
              (click)="reject()"
              i18n
            >
              {{ i18n.t('Xác nhận từ chối') }}
            </button>
          </div>
        </section>
      }

      @if (c.rejectReason) {
        <div class="notice" role="status">
          <strong i18n>{{ i18n.t('Lý do từ chối gần nhất:') }}</strong> {{ c.rejectReason }}
        </div>
      }

      <div class="layout">
        <section class="card" aria-labelledby="terms-title">
          <h2 class="card__title" id="terms-title" i18n>{{ i18n.t('Điều khoản') }}</h2>
          <dl>
            <dt i18n>{{ i18n.t('Đối tác') }}</dt>
            <dd>{{ partnerName() }}</dd>
            <dt i18n>{{ i18n.t('Chi nhánh') }}</dt>
            <dd>{{ branchName() }}</dd>
            <dt i18n>{{ i18n.t('Hướng') }}</dt>
            <dd>{{ directionText(c.direction) }}</dd>
            <dt>Incoterms</dt>
            <dd class="mono">{{ c.incoterm }} {{ c.incotermPlace ?? '' }}</dd>
            <dt i18n>{{ i18n.t('Ngày ký') }}</dt>
            <dd class="xnk-num">{{ dateText(c.signedDate) }}</dd>
            <dt i18n>{{ i18n.t('Hiệu lực') }}</dt>
            <dd class="xnk-num">{{ dateText(c.validFrom) }} – {{ dateText(c.validTo) }}</dd>
            <dt i18n>{{ i18n.t('Thanh toán') }}</dt>
            <dd>
              @if (termsText(); as text) {
                {{ text }}
              } @else {
                <span class="muted" i18n>{{
                  i18n.t('Chưa thỏa thuận; công nợ không có hạn.')
                }}</span>
              }
            </dd>
          </dl>
        </section>

        <section class="card" aria-labelledby="value-title">
          <h2 class="card__title" id="value-title" i18n>{{ i18n.t('Giá trị và duyệt') }}</h2>
          <dl>
            <dt i18n>{{ i18n.t('Giá trị') }}</dt>
            <dd class="xnk-num">{{ amount(c) }}</dd>
            <dt i18n>{{ i18n.t('Trạng thái') }}</dt>
            <dd>
              <span class="xnk-status" [class]="'xnk-status xnk-status--' + statusTone(c.status)">{{
                statusText(c.status)
              }}</span>
            </dd>
            <dt i18n>{{ i18n.t('Cần Giám đốc XNK') }}</dt>
            <dd>{{ c.requiresDirectorApproval ? yes : no }}</dd>
            <dt i18n>{{ i18n.t('Số đơn hàng') }}</dt>
            <dd class="xnk-num">{{ orders().length }}</dd>
          </dl>
        </section>
      </div>

      <section class="table-wrap" aria-labelledby="orders-title">
        <h2 class="card__title" id="orders-title" style="padding: 16px 16px 0; margin: 0" i18n>
          {{ i18n.t('Đơn hàng thuộc hợp đồng') }}
        </h2>
        <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
          <thead>
            <tr>
              <th scope="col" i18n>{{ i18n.t('Số đơn') }}</th>
              <th scope="col" i18n>{{ i18n.t('Ngày đơn') }}</th>
              <th scope="col" class="num" i18n>{{ i18n.t('Tổng tiền') }}</th>
              <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
              <th scope="col">
                <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (o of orders(); track o.id) {
              <tr>
                <td>{{ o.no }}</td>
                <td class="xnk-num">{{ dateText(o.orderDate) }}</td>
                <td class="num xnk-num">{{ formatMoney(o.totalAmount) }} {{ o.currency }}</td>
                <td>
                  <span
                    class="xnk-status"
                    [class]="'xnk-status xnk-status--' + orderTone(o.status)"
                    >{{ orderText(o.status) }}</span
                  >
                </td>
                <td>
                  <a class="link" [routerLink]="['/orders', o.id]" (click)="leaveModal()" i18n>{{
                    i18n.t('Mở')
                  }}</a>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="state" i18n>{{ i18n.t('Chưa có đơn hàng nào.') }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </section>
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }

    @if (inModal && contract()) {
      <footer class="modal-foot">
        <ng-container *ngTemplateOutlet="actionButtons" />
      </footer>
    }
  `,
})
export class ContractDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có từ route /contracts/:id (withComponentInputBinding). Trong popup để trống và lấy từ NZ_MODAL_DATA. */
  readonly id = input<string>();

  private readonly modalData = inject<ContractDetailModalData | null>(NZ_MODAL_DATA, {
    optional: true,
  });
  private readonly modalRef = inject<NzModalRef | null>(NzModalRef, { optional: true });
  /** Mở trong popup: ẩn topbar, hiện header và footer hành động. */
  readonly inModal = this.modalData !== null;
  readonly resolvedId = computed(() => this.id() ?? this.modalData?.id ?? '');

  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly working = inject(WorkingBranchStore);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);

  readonly yes = xnkT('Có');
  readonly no = xnkT('Không');

  readonly contract = signal<ContractItem | null>(null);
  /** Hợp đồng vượt ngưỡng cần Giám đốc XNK duyệt; báo qua thông báo khi trạng thái này xuất hiện. */
  private readonly directorHint = computed<string | null>(() => {
    const c = this.contract();
    if (this.actions().directorBlocked) {
      return xnkT(
        'Hợp đồng này vượt ngưỡng và cần Giám đốc XNK duyệt. Tài khoản của bạn không có vai trò này nên không duyệt được.',
      );
    }
    if (c?.status === 'PENDING_APPROVAL' && c.requiresDirectorApproval) {
      return xnkT('Hợp đồng này cần Giám đốc XNK duyệt vì giá trị đã vượt ngưỡng.');
    }
    return null;
  });
  private readonly submitterHint = computed<string | null>(() => {
    const c = this.contract();
    return c?.status === 'PENDING_APPROVAL' && this.actions().isSubmitter
      ? xnkT('Bạn là người nộp hợp đồng này, nên không được tự duyệt.')
      : null;
  });
  private readonly directorToast = showStatusNotice(this.directorHint, (text) => ({
    type: 'warning',
    text,
  }));
  private readonly submitterToast = showStatusNotice(this.submitterHint, (text) => ({
    type: 'info',
    text,
  }));
  readonly loadError = signal(false);
  readonly busy = signal(false);
  readonly orders = signal<OrderItem[]>([]);
  readonly partnerLabel = signal<string | null>(null);
  readonly rejectOpen = signal(false);
  readonly rejectReason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(1000)],
  });

  private etag: string | null = null;

  /** Nút hiện theo vai trò và trạng thái (đã kiểm thử trong trade.logic.unit.spec.ts). */
  readonly actions = computed<ContractActions>(() => {
    const c = this.contract();
    if (c === null) {
      return {
        canEdit: false,
        canSubmit: false,
        canApprove: false,
        canReject: false,
        canCancel: false,
        directorBlocked: false,
        isSubmitter: false,
      };
    }
    const user = this.access.user();
    const actor = {
      id: user?.id ?? '',
      permissions: user?.permissions ?? [],
      roles: user?.roles ?? [],
    };
    return contractActions(c, actor);
  });

  readonly canCreateOrder = computed(() => this.contract()?.status === 'APPROVED');
  readonly orderQueryParams = computed(() => ({ contractId: this.resolvedId() }));

  readonly statusInfo = computed(() => {
    const c = this.contract();
    return c ? { label: contractStatusLabel(c.status), tone: contractStatusTone(c.status) } : null;
  });

  readonly termsText = computed(() => paymentTermsSummary(this.contract()?.paymentTerms));

  readonly partnerName = computed(() => this.partnerLabel() ?? this.contract()?.partnerId ?? '');
  readonly branchName = computed(() => {
    const c = this.contract();
    return this.working.allowed().find((b) => b.id === c?.branchId)?.name ?? c?.branchId ?? '';
  });

  ngOnInit(): void {
    void this.reload();
  }

  /** Trong popup: đóng popup trước khi chuyển trang (Sửa, Tạo đơn hàng, Mở đơn). */
  leaveModal(): void {
    this.modalRef?.close();
  }

  async submit(): Promise<void> {
    await this.act(
      () => this.api.submitContract(this.resolvedId(), this.requireEtag()),
      xnkT('Đã nộp hợp đồng.'),
    );
  }

  confirmApprove(): void {
    this.modal.confirm({
      nzTitle: xnkT('Duyệt hợp đồng này?'),
      nzContent: xnkT('Sau khi duyệt, hợp đồng dùng được để lập đơn hàng.'),
      nzOkText: xnkT('Duyệt'),
      nzCancelText: xnkT('Hủy'),
      nzOnOk: () =>
        this.act(
          () => this.api.approveContract(this.resolvedId(), this.requireEtag()),
          xnkT('Đã duyệt hợp đồng.'),
        ),
    });
  }

  toggleReject(): void {
    this.rejectOpen.update((open) => !open);
    this.rejectReason.reset('');
  }

  async reject(): Promise<void> {
    this.rejectReason.markAsTouched();
    const reason = this.rejectReason.value.trim();
    if (this.rejectReason.invalid || reason === '') {
      return;
    }
    await this.act(
      () => this.api.rejectContract(this.resolvedId(), this.requireEtag(), reason),
      xnkT('Đã từ chối hợp đồng.'),
    );
    this.rejectOpen.set(false);
  }

  confirmCancel(): void {
    this.modal.confirm({
      nzTitle: xnkT('Hủy hợp đồng này?'),
      nzContent: xnkT('Hợp đồng đã hủy không lập thêm đơn hàng được.'),
      nzOkText: xnkT('Hủy hợp đồng'),
      nzOkDanger: true,
      nzCancelText: xnkT('Đóng'),
      nzOnOk: () =>
        this.act(
          () => this.api.cancelContract(this.resolvedId(), this.requireEtag()),
          xnkT('Đã hủy hợp đồng.'),
        ),
    });
  }

  statusText(status: ContractItem['status']): string {
    return contractStatusLabel(status);
  }

  statusTone(status: ContractItem['status']) {
    return contractStatusTone(status);
  }

  directionText(direction: ContractItem['direction']): string {
    return directionLabel(direction);
  }

  dateText(value: string | undefined): string {
    return formatDate(value);
  }

  amount(c: ContractItem): string {
    return `${formatMoney(c.totalValue)} ${c.currency}`;
  }

  readonly formatMoney = formatMoney;

  orderText(status: OrderItem['status']): string {
    return orderStatusLabel(status);
  }

  orderTone(status: OrderItem['status']) {
    return orderStatusTone(status);
  }

  /** Chạy một thao tác, rồi tải lại để lấy phiên bản (ETag) mới. Lỗi hiện thông báo nghiệp vụ. */
  private async act<T>(call: () => Observable<T>, success: string): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(call());
      this.message.success(success);
      await this.reload();
    } catch (err) {
      this.message.error(tradeErrorMessage(err));
      // Trạng thái có thể đã đổi ở phía server (409): tải lại để hiện đúng.
      await this.reload();
    } finally {
      this.busy.set(false);
    }
  }

  private requireEtag(): string {
    if (!this.etag) {
      throw new Error('ETAG_MISSING');
    }
    return this.etag;
  }

  private async reload(): Promise<void> {
    try {
      const { value, etag } = await firstValueFrom(this.api.getContract(this.resolvedId()));
      this.contract.set(value);
      this.etag = etag;
      this.loadError.set(false);
      this.loadOrders(value.id);
      this.loadPartner(value.partnerId);
    } catch {
      this.loadError.set(true);
    }
  }

  private loadOrders(contractId: string): void {
    this.api
      .listOrders({ contractId, limit: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.orders.set(page.items),
        error: () => this.orders.set([]),
      });
  }

  private loadPartner(partnerId: string): void {
    this.master
      .getPartner(partnerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ value }) => this.partnerLabel.set(`${value.name} (${value.code})`),
        error: () => this.partnerLabel.set(null),
      });
  }
}
