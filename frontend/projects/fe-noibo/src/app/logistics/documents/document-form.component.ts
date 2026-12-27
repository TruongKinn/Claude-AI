import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map, merge } from 'rxjs';
import { AccessContextStore, IdempotentAction, TopbarComponent, xnkT, XnkI18n } from 'shared-ui';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { TRADE_API } from '../../trade/trade.api';
import type { OrderItem } from '../../trade/models';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { LOGISTICS_API } from '../logistics.api';
import type {
  DocumentFileItem,
  DocumentItem,
  DocumentType,
  ShipmentItem,
  DocumentWriteBody,
} from '../logistics.models';
import {
  checkUploadFile,
  documentActions,
  filesToShow,
  formatFileSize,
  isEditableStatus,
  isPartnerDocument,
} from './document.logic';
import {
  documentStatusLabel,
  documentStatusTone,
  documentTypeLabel,
  logisticsErrorMessage,
  scanStatusLabel,
  scanStatusTone,
  type LogisticsTone,
} from '../logistics-labels';
import { PartnerDirectory } from '../../shared/partner-directory';
import { NzTableModule } from 'ng-zorro-antd/table';

const DOCUMENT_TYPES: readonly DocumentType[] = [
  'COMMERCIAL_INVOICE',
  'PACKING_LIST',
  'BILL_OF_LADING',
  'AIR_WAYBILL',
  'CERTIFICATE_OF_ORIGIN',
  'CUSTOMS_DECLARATION',
];

/**
 * Lập chứng từ (document:create) và sửa chứng từ nháp hoặc bị từ chối (document:update).
 * Tạo xong chuyển sang sửa để tải tệp. Tệp hiển thị trạng thái quét; nộp chỉ khi mọi tệp CLEAN (ở trang chi tiết).
 */
@Component({
  selector: 'xnk-document-form-page',
  imports: [
    NzTableModule,
    ReactiveFormsModule,
    RouterLink,
    TopbarComponent,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      nz-select,
      input[nz-input] {
        width: 100%;
      }
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
        max-width: 880px;
        margin-bottom: var(--xnk-space-4);
      }
      .card__title {
        margin: 0 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--xnk-space-3) var(--xnk-space-4);
      }
      /* Field có nz-select dùng <div> thay cho <label>: click vào label chuyển sang ô input bên trong select, làm dropdown mở rồi đóng ngay. */
      label,
      .fld {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
      }
      .field {
        font: inherit;
        font-size: var(--xnk-text-base);
        padding: 6px 10px;
        border: 1px solid var(--xnk-rule);
        border-radius: 6px;
        background: var(--xnk-paper);
        color: var(--xnk-text);
      }
      .wide {
        grid-column: 1 / -1;
      }
      .bar {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        flex-wrap: wrap;
        margin-top: var(--xnk-space-3);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      .notice {
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
        max-width: 880px;
      }
      .xnk-status {
        display: inline-block;
      }
    `,
  ],
  template: `
    <xnk-topbar
      [breadcrumb]="[
        i18n.t('Nghiệp vụ'),
        i18n.t('Chứng từ'),
        isEdit() ? (doc()?.no ?? '…') : i18n.t('Chứng từ mới'),
      ]"
      [status]="statusInfo()"
    >
      <div xnkActions class="bar">
        <a nz-button nzType="default" routerLink="/documents" i18n>{{
          i18n.t('Quay lại danh sách')
        }}</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title">{{ isEdit() ? titleEdit : titleNew }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Chọn loại chứng từ và đơn hàng đã duyệt. Tệp đính kèm được quét trước khi nộp.') }}
    </p>

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được chứng từ. Thử lại sau.') }}
      </p>
    }

    @if (isEdit() && doc(); as d) {
      @if (d.rejectReason) {
        <div class="notice" role="status">
          <strong i18n>{{ i18n.t('Lý do từ chối gần nhất:') }}</strong> {{ d.rejectReason }}
        </div>
      }
    }

    <section class="card" aria-labelledby="fields-title">
      <h2 class="card__title" id="fields-title" i18n>{{ i18n.t('Thông tin chứng từ') }}</h2>
      <form [formGroup]="form" (ngSubmit)="save()" class="grid">
        <div class="fld">
          <span i18n>{{ i18n.t('Loại chứng từ') }}</span>
          <nz-select formControlName="type" [nzOptions]="typeOptions" [attr.aria-required]="true" />
        </div>
        <div class="fld">
          <span i18n>{{ i18n.t('Đơn hàng đã duyệt') }}</span>
          <nz-select
            formControlName="orderId"
            [nzOptions]="orderOptions()"
            [nzPlaceHolder]="i18n.t('Chọn đơn hàng')"
            nzShowSearch
            [attr.aria-required]="true"
          />
        </div>
        <div class="fld">
          <span i18n>{{ i18n.t('Lô hàng (không bắt buộc)') }}</span>
          <nz-select
            formControlName="shipmentId"
            [nzOptions]="shipmentOptions()"
            [nzPlaceHolder]="i18n.t('Không gắn lô hàng')"
            nzAllowClear
            nzShowSearch
          />
        </div>
        <label class="wide">
          <span i18n>{{ i18n.t('Ghi chú') }}</span>
          <textarea class="field" formControlName="note" rows="2" maxlength="1000"></textarea>
        </label>

        @if (formError()) {
          <p class="error-text wide" role="alert">{{ formError() }}</p>
        }

        <div class="wide bar">
          <button nz-button nzType="primary" type="submit" [disabled]="busy() || !canSave()" i18n>
            {{ isEdit() ? i18n.t('Lưu thay đổi') : i18n.t('Tạo chứng từ nháp') }}
          </button>
        </div>
      </form>
    </section>

    @if (isEdit()) {
      <section class="card" aria-labelledby="files-title">
        <h2 class="card__title" id="files-title" i18n>{{ i18n.t('Tệp đính kèm') }}</h2>
        <p class="sub" i18n>
          {{
            i18n.t(
              'PDF, XLSX hoặc ảnh, tối đa 20 MB. Tệp đang quét không nộp được cho đến khi sạch.'
            )
          }}
        </p>

        <div class="bar" style="justify-content: flex-start; margin-bottom: 12px">
          <input
            type="file"
            accept=".pdf,.xlsx,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            [attr.aria-label]="i18n.t('Chọn tệp đính kèm')"
            [disabled]="!editable() || busy()"
            (change)="onFileChosen($event)"
          />
          <button
            nz-button
            nzType="default"
            type="button"
            [disabled]="busy()"
            (click)="reload()"
            i18n
          >
            {{ i18n.t('Làm mới trạng thái quét') }}
          </button>
        </div>

        @if (uploadError(); as message) {
          <p class="error-text" role="alert">{{ message }}</p>
        }

        <div class="table-wrap">
          <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
            <thead>
              <tr>
                <th scope="col" i18n>{{ i18n.t('Tên tệp') }}</th>
                <th scope="col" i18n>{{ i18n.t('Cỡ') }}</th>
                <th scope="col" i18n>{{ i18n.t('Phiên bản') }}</th>
                <th scope="col" i18n>{{ i18n.t('Quét') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (f of currentFiles(); track f.id) {
                <tr>
                  <td>{{ f.fileName ?? '—' }}</td>
                  <td class="xnk-num">{{ size(f) }}</td>
                  <td class="xnk-num">{{ f.version ?? 1 }}</td>
                  <td>
                    <span
                      class="xnk-status"
                      [class]="'xnk-status xnk-status--' + scanTone(f.scanStatus)"
                      >{{ scanText(f.scanStatus) }}</span
                    >
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4" class="state" i18n>{{ i18n.t('Chưa có tệp đính kèm.') }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>
      </section>
    }
  `,
})
export class DocumentFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi sửa (/documents/:id/edit); không có khi lập mới. */
  readonly id = input<string>();

  private readonly api = inject(LOGISTICS_API);
  private readonly trade = inject(TRADE_API);
  readonly partners = inject(PartnerDirectory);
  private readonly access = inject(AccessContextStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly titleNew = xnkT('Lập chứng từ');
  readonly titleEdit = xnkT('Sửa chứng từ');
  readonly types = DOCUMENT_TYPES;
  readonly typeOptions = DOCUMENT_TYPES.map((t) => ({ label: this.typeText(t), value: t }));
  readonly orderOptions = computed(() =>
    this.orders().map((o) => ({
      label: `${o.no} · ${this.partners.name(o.partnerId)}`,
      value: o.id,
    })),
  );
  readonly shipmentOptions = computed(() =>
    this.shipmentsForOrder().map((s) => ({ label: s.no, value: s.id })),
  );

  /** Khóa idempotency của lệnh tạo: giữ khi chưa rõ kết quả, đổi khi server đã từ chối hoặc nội dung khác. */
  private readonly createAction = new IdempotentAction();

  readonly doc = signal<DocumentItem | null>(null);
  private etag: string | null = null;
  readonly loadError = signal(false);
  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);
  readonly uploadError = signal<string | null>(null);
  readonly orders = signal<OrderItem[]>([]);
  readonly shipments = signal<ShipmentItem[]>([]);

  readonly form = new FormGroup({
    type: new FormControl<DocumentType>('COMMERCIAL_INVOICE', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    orderId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    shipmentId: new FormControl('', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
  });

  /** Trạng thái form theo thời gian thực: đọc thẳng form.valid hay control.value trong computed() không được theo dõi. */
  private readonly formState = toSignal(
    merge(this.form.valueChanges, this.form.statusChanges).pipe(map(() => this.readForm())),
    { initialValue: this.readForm() },
  );

  readonly isEdit = computed(() => this.id() !== undefined);

  readonly editable = computed(() => {
    const d = this.doc();
    if (!this.isEdit()) {
      return true;
    }
    if (d === null) {
      return false;
    }
    const user = this.access.user();
    return documentActions(d, { id: user?.id ?? '', permissions: user?.permissions ?? [] }).canEdit;
  });

  readonly partnerOwned = computed(() => {
    const d = this.doc();
    return d !== null && isPartnerDocument(d);
  });

  /** Chứng từ do đối tác lập hoặc không sửa được: báo bằng thông báo khi mở màn hình. */
  private readonly partnerHint = computed<string | null>(() =>
    this.isEdit() && this.doc() && this.partnerOwned()
      ? xnkT(
          'Chứng từ này do đối tác lập trên cổng. Chỉ đối tác sửa, tải tệp và nộp được; nhân viên duyệt hoặc từ chối.',
        )
      : null,
  );
  private readonly lockedHint = computed<string | null>(() =>
    this.isEdit() && this.doc() && !this.partnerOwned() && !this.editable()
      ? xnkT('Chứng từ này không sửa được ở trạng thái hiện tại. Chỉ sửa khi nháp hoặc bị từ chối.')
      : null,
  );
  private readonly partnerToast = showStatusNotice(this.partnerHint, (text) => ({
    type: 'info',
    text,
  }));
  private readonly lockedToast = showStatusNotice(this.lockedHint, (text) => ({
    type: 'info',
    text,
  }));

  readonly canSave = computed(() => this.editable() && this.formState().valid);

  readonly currentFiles = computed<DocumentFileItem[]>(() => {
    const d = this.doc();
    return d ? filesToShow(d) : [];
  });

  readonly statusInfo = computed(() => {
    const d = this.doc();
    return d ? { label: documentStatusLabel(d.status), tone: documentStatusTone(d.status) } : null;
  });

  readonly shipmentsForOrder = computed(() => {
    const { orderId } = this.formState();
    return this.shipments().filter((s) => s.orderId === orderId);
  });

  ngOnInit(): void {
    this.partners.load();
    // Đổi đơn hàng thì bỏ lô hàng đã chọn nếu lô đó thuộc đơn khác.
    this.form.controls.orderId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((orderId) => {
        const chosen = this.shipments().find((s) => s.id === this.form.controls.shipmentId.value);
        if (chosen && chosen.orderId !== orderId) {
          this.form.controls.shipmentId.setValue('');
        }
      });
    this.trade.listOrders({ status: 'APPROVED', limit: 100 }).subscribe({
      next: (page) => this.orders.set(page.items),
      error: () => this.orders.set([]),
    });
    this.api.listShipments({ limit: 100 }).subscribe({
      next: (page) => this.shipments.set(page.items),
      error: () => this.shipments.set([]),
    });
    if (this.isEdit()) {
      this.reload(true);
    }
  }

  typeText(type: DocumentType): string {
    return documentTypeLabel(type);
  }

  scanText(status: DocumentFileItem['scanStatus']): string {
    return scanStatusLabel(status);
  }

  scanTone(status: DocumentFileItem['scanStatus']): LogisticsTone {
    return scanStatusTone(status);
  }

  size(file: DocumentFileItem): string {
    return formatFileSize(file.sizeBytes);
  }

  /** Tải lại chứng từ (kèm ETag mới) để cập nhật trạng thái quét và phiên bản. */
  reload(patchForm = false): void {
    const id = this.id();
    if (!id) {
      return;
    }
    this.api.getDocument(id).subscribe({
      next: ({ value, etag }) => {
        this.doc.set(value);
        this.etag = etag ?? String(value.version ?? 1);
        this.loadError.set(false);
        if (patchForm) {
          this.form.patchValue({
            type: value.type,
            orderId: value.orderId,
            shipmentId: value.shipmentId ?? '',
            note: value.note ?? '',
          });
          if (!isEditableStatus(value.status) || isPartnerDocument(value)) {
            this.form.disable();
          }
        }
      },
      error: () => this.loadError.set(true),
    });
  }

  save(): void {
    if (!this.canSave()) {
      return;
    }
    const raw = this.form.getRawValue();
    const body: DocumentWriteBody = {
      type: raw.type,
      orderId: raw.orderId,
      shipmentId: raw.shipmentId === '' ? null : raw.shipmentId,
      note: raw.note.trim(),
    };
    this.busy.set(true);
    this.formError.set(null);
    if (!this.isEdit()) {
      this.api
        .createDocument(body, this.createAction.keyFor(JSON.stringify(body)))
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (created) => {
            this.createAction.succeeded();
            this.busy.set(false);
            this.message.success(xnkT('Đã tạo chứng từ nháp. Tải tệp đính kèm rồi nộp.'));
            void this.router.navigate(['/documents', created.id, 'edit'], { replaceUrl: true });
          },
          error: (err: unknown) => {
            this.createAction.failed(err);
            this.fail(err);
          },
        });
      return;
    }
    this.api
      .updateDocument(this.id() as string, this.etag ?? '0', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(xnkT('Đã lưu chứng từ.'));
          this.reload();
        },
        error: (err: unknown) => this.fail(err),
      });
  }

  onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const check = checkUploadFile(file);
    if (check !== null) {
      this.uploadError.set(
        check === 'TOO_LARGE'
          ? xnkT('Tệp vượt quá 20 MB.')
          : check === 'EMPTY'
            ? xnkT('Tệp rỗng.')
            : xnkT('Loại tệp không được phép. Chỉ nhận PDF, XLSX và ảnh.'),
      );
      return;
    }
    this.uploadError.set(null);
    this.busy.set(true);
    this.api
      .uploadDocumentFile(this.id() as string, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(xnkT('Đã nhận tệp. Đang quét.'));
          this.reload();
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.uploadError.set(logisticsErrorMessage(err));
        },
      });
  }

  private readForm(): { valid: boolean; orderId: string } {
    return { valid: this.form.valid, orderId: this.form.controls.orderId.value };
  }

  private fail(err: unknown): void {
    this.busy.set(false);
    this.formError.set(logisticsErrorMessage(err));
  }
}
