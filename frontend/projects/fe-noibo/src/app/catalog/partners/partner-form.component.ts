import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { NZ_MODAL_DATA, NzModalRef } from 'ng-zorro-antd/modal';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, firstValueFrom, of } from 'rxjs';
import {
  AccessContextStore,
  TopbarComponent,
  serverValidationDetail,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { toPartnerWrite } from './partner-payload';
import type { PartnerContact } from '../../master-data/models';

/** Dữ liệu khi mở form trong popup. Không có id là tạo mới. */
export interface PartnerFormModalData {
  id?: string;
}

/** Một dòng người liên hệ trong form. */
type ContactGroup = FormGroup<{
  name: FormControl<string>;
  email: FormControl<string>;
  phone: FormControl<string>;
}>;

/** Thông báo lỗi lưu theo mã HTTP. */
export function partnerSaveErrorMessage(err: unknown): string {
  const status = (err as { status?: number } | null)?.status;
  switch (status) {
    case 403:
      return xnkT('Bạn không có quyền lưu đối tác.');
    case 409:
      return xnkT('Đối tác đã được người khác sửa. Tải lại trang rồi thử lại.');
    case 422:
      return (
        serverValidationDetail(err) ??
        xnkT('Dữ liệu chưa hợp lệ. Kiểm tra mã, quốc gia và loại đối tác.')
      );
    default:
      return xnkT('Không lưu được. Thử lại sau.');
  }
}

/**
 * Tạo (/partners/new) hoặc xem, sửa (/partners/:id) đối tác.
 * Mã số thuế và tài khoản ngân hàng: hiện đúng giá trị che của API. Chỉ gửi khi người dùng nhập giá trị mới.
 */
@Component({
  selector: 'xnk-partner-form-page',
  imports: [
    ReactiveFormsModule,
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
        max-width: 720px;
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-6);
        margin-bottom: var(--xnk-space-4);
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: var(--xnk-space-4);
      }
      .field > span {
        font-size: var(--xnk-text-sm);
        font-weight: 500;
      }
      .hint {
        font-size: var(--xnk-text-xs);
        color: var(--xnk-text-muted);
      }
      .contact {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr auto;
        gap: 8px;
        margin-bottom: 8px;
      }
      .modal-head {
        padding: 0 0 var(--xnk-space-4);
        border-bottom: 1px solid var(--xnk-rule);
        margin-bottom: var(--xnk-space-4);
      }
      .modal-head h2 {
        margin: 0;
        font-size: var(--xnk-text-lg);
        font-weight: 600;
      }
      .actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        max-width: 720px;
      }
      @media (max-width: 900px) {
        .contact {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    @if (!inModal) {
      <xnk-topbar [breadcrumb]="breadcrumb()" />
      <h1 class="page-title">{{ isEdit() ? name() : newTitle }}</h1>
    } @else {
      <div class="modal-head">
        <h2>{{ isEdit() ? name() : newTitle }}</h2>
      </div>
    }

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được đối tác. Thử lại sau.') }}
      </p>
    }

    @if (!loading() && !loadError()) {
      <form [formGroup]="form" (ngSubmit)="save()" class="card" novalidate>
        <label class="field">
          <span i18n>{{ i18n.t('Mã đối tác') }}</span>
          <input nz-input formControlName="code" maxlength="40" />
          @if (form.controls.code.touched && form.controls.code.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập mã đối tác.') }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Tên đối tác') }}</span>
          <input nz-input formControlName="name" maxlength="200" />
          @if (form.controls.name.touched && form.controls.name.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập tên đối tác.') }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Quốc gia (mã ISO, 2 ký tự)') }}</span>
          <input
            nz-input
            formControlName="country"
            maxlength="2"
            style="text-transform: uppercase"
          />
          @if (form.controls.country.touched && form.controls.country.invalid) {
            <small class="error" role="alert" i18n>{{
              i18n.t('Quốc gia gồm đúng 2 chữ cái, ví dụ VN.')
            }}</small>
          }
        </label>

        <div class="field">
          <span i18n>{{ i18n.t('Loại') }}</span>
          <nz-select
            formControlName="type"
            [nzOptions]="typeOptions"
            [attr.aria-label]="i18n.t('Loại đối tác')"
          />
        </div>

        <label class="field">
          <span i18n>{{ i18n.t('Địa chỉ') }}</span>
          <input nz-input formControlName="address" maxlength="400" />
        </label>

        <div class="field">
          <span i18n>{{ i18n.t('Đồng tiền mặc định') }}</span>
          <nz-select
            formControlName="defaultCurrency"
            [nzOptions]="currencyOptions()"
            nzAllowClear
            [attr.aria-label]="i18n.t('Đồng tiền mặc định')"
          />
        </div>

        <label class="field">
          <span i18n>{{ i18n.t('Mã số thuế') }}</span>
          <input nz-input formControlName="taxNo" autocomplete="off" />
          @if (isEdit()) {
            <small class="hint" i18n>{{
              i18n.t(
                'Giá trị đang hiện là bản che. Nhập giá trị mới để thay; để nguyên thì không đổi.'
              )
            }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Tài khoản ngân hàng') }}</span>
          <input nz-input formControlName="bankAccount" autocomplete="off" />
          @if (isEdit()) {
            <small class="hint" i18n>{{
              i18n.t(
                'Giá trị đang hiện là bản che. Nhập giá trị mới để thay; để nguyên thì không đổi.'
              )
            }}</small>
          }
        </label>

        <div class="field">
          <span i18n>{{ i18n.t('Người liên hệ') }}</span>
          <div formArrayName="contacts">
            @for (c of form.controls.contacts.controls; track $index; let i = $index) {
              <div class="contact" [formGroupName]="i">
                <input
                  nz-input
                  formControlName="name"
                  [placeholder]="namePh"
                  [attr.aria-label]="i18n.t('Tên người liên hệ')"
                />
                <input
                  nz-input
                  formControlName="email"
                  type="email"
                  [placeholder]="emailPh"
                  [attr.aria-label]="i18n.t('Email người liên hệ')"
                />
                <input
                  nz-input
                  formControlName="phone"
                  [placeholder]="phonePh"
                  [attr.aria-label]="i18n.t('Điện thoại người liên hệ')"
                />
                @if (canManage()) {
                  <button nz-button nzType="link" type="button" (click)="removeContact(i)" i18n>
                    {{ i18n.t('Xóa') }}
                  </button>
                }
              </div>
            }
          </div>
          @if (canManage()) {
            <div>
              <button nz-button type="button" (click)="addContact()" i18n>
                {{ i18n.t('Thêm người liên hệ') }}
              </button>
            </div>
          }
        </div>
      </form>

      <div class="actions">
        <button nz-button nzType="default" type="button" (click)="cancel()" i18n>
          {{ i18n.t('Hủy') }}
        </button>
        @if (canManage()) {
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="saving()"
            (click)="save()"
            i18n
          >
            {{ i18n.t('Lưu') }}
          </button>
        }
      </div>
    }
  `,
})
export class PartnerFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi mở /partners/:id. Không có khi tạo mới. */
  readonly id = input<string>();

  private readonly modalData = inject<PartnerFormModalData | null>(NZ_MODAL_DATA, {
    optional: true,
  });
  private readonly modalRef = inject<NzModalRef | null>(NzModalRef, { optional: true });
  /** true khi mở trong popup từ danh sách đối tác. */
  readonly inModal = this.modalData !== null;
  readonly resolvedId = computed(() => this.id() ?? this.modalData?.id ?? '');

  private readonly api = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly newTitle = xnkT('Thêm đối tác');
  readonly namePh = xnkT('Tên');
  readonly emailPh = 'Email';
  readonly phonePh = xnkT('Điện thoại');
  readonly typeOptions = [
    { label: xnkT('Nhà cung cấp'), value: 'SUPPLIER' },
    { label: xnkT('Khách hàng'), value: 'CUSTOMER' },
    { label: xnkT('Cả hai'), value: 'BOTH' },
  ];

  /** Khóa idempotency giữ nguyên qua các lần lưu lại (api-conventions mục 5). */
  private readonly idempotencyKey = crypto.randomUUID();

  readonly canManage = computed(() => this.access.hasPermission('partner:manage'));
  readonly isEdit = computed(() => this.resolvedId() !== '');
  readonly name = signal('');
  readonly breadcrumb = computed(() => [
    xnkT('Danh mục'),
    xnkT('Đối tác'),
    this.isEdit() ? this.name() || this.newTitle : this.newTitle,
  ]);

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly currencyOptions = signal<{ label: string; value: string }[]>([]);

  readonly form = this.fb.group({
    code: this.fb.control('', [Validators.required, Validators.maxLength(40)]),
    name: this.fb.control('', [Validators.required, Validators.maxLength(200)]),
    country: this.fb.control('', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]),
    type: this.fb.control<'SUPPLIER' | 'CUSTOMER' | 'BOTH'>('SUPPLIER', Validators.required),
    address: this.fb.control(''),
    defaultCurrency: this.fb.control(''),
    taxNo: this.fb.control(''),
    bankAccount: this.fb.control(''),
    contacts: this.fb.array<ContactGroup>([]),
  });

  private etag: string | null = null;

  async ngOnInit(): Promise<void> {
    if (!this.canManage()) {
      this.form.disable();
    }
    try {
      const currencies = await firstValueFrom(
        this.api.listCurrencies().pipe(catchError(() => of([]))),
      );
      this.currencyOptions.set(currencies.map((c) => ({ label: c.code, value: c.code })));
      if (this.isEdit()) {
        const { value, etag } = await firstValueFrom(this.api.getPartner(this.resolvedId()));
        this.etag = etag;
        this.name.set(value.name);
        this.form.patchValue({
          code: value.code,
          name: value.name,
          country: value.country,
          type: value.type,
          address: value.address ?? '',
          defaultCurrency: value.defaultCurrency ?? '',
          // Giá trị đã che từ API: giữ nguyên để hiển thị, không gửi lại khi không đổi.
          taxNo: value.taxNo ?? '',
          bankAccount: value.bankAccount ?? '',
        });
        for (const contact of value.contacts ?? []) {
          this.form.controls.contacts.push(this.contactGroup(contact));
        }
      }
      this.loading.set(false);
    } catch {
      this.loadError.set(true);
      this.loading.set(false);
    }
  }

  addContact(): void {
    this.form.controls.contacts.push(this.contactGroup());
  }

  removeContact(index: number): void {
    this.form.controls.contacts.removeAt(index);
  }

  async save(): Promise<void> {
    if (this.saving() || !this.canManage()) {
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      const contacts = raw.contacts.filter((c) => c.name || c.email || c.phone);
      const body = toPartnerWrite({
        ...raw,
        contacts: contacts.map((c) => ({ name: c.name, email: c.email, phone: c.phone })),
      });
      if (this.isEdit()) {
        if (!this.etag) {
          // PATCH cần If-Match; không có phiên bản thì không sửa để tránh ghi đè.
          throw new Error('ETAG_MISSING');
        }
        await firstValueFrom(this.api.updatePartner(this.resolvedId(), this.etag, body));
      } else {
        await firstValueFrom(this.api.createPartner(body, this.idempotencyKey));
      }
      this.message.success(xnkT('Đã lưu đối tác.'));
      if (this.inModal) {
        this.modalRef?.close(true);
      } else {
        void this.router.navigateByUrl('/partners');
      }
    } catch (err) {
      this.message.error(partnerSaveErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  /** Đóng popup, hoặc quay về danh sách khi mở theo đường dẫn. */
  cancel(): void {
    if (this.inModal) {
      this.modalRef?.close();
    } else {
      void this.router.navigateByUrl('/partners');
    }
  }

  private contactGroup(contact?: Partial<PartnerContact>): ContactGroup {
    return this.fb.group({
      name: this.fb.control(contact?.name ?? ''),
      email: this.fb.control(contact?.email ?? ''),
      phone: this.fb.control(contact?.phone ?? ''),
    });
  }
}
