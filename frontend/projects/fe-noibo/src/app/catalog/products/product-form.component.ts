import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { firstValueFrom } from 'rxjs';
import { AccessContextStore, TopbarComponent, serverValidationDetail, xnkT, XnkI18n } from 'shared-ui';
import { HsCodeOption, MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { ProductItem } from '../../master-data/models';

/** Thông báo lỗi lưu theo mã HTTP. */
export function productSaveErrorMessage(err: unknown): string {
  const status = (err as { status?: number } | null)?.status;
  switch (status) {
    case 403:
      return xnkT('Bạn không có quyền lưu sản phẩm.');
    case 409:
      return xnkT('Sản phẩm đã được người khác sửa. Mở lại từ danh sách rồi thử lại.');
    case 422:
      return serverValidationDetail(err) ?? xnkT('Dữ liệu chưa hợp lệ. Kiểm tra mã SKU và mã HS.');
    default:
      return xnkT('Không lưu được. Thử lại sau.');
  }
}

/**
 * Tạo (/products/new) hoặc sửa (/products/:id) sản phẩm.
 * Contract chưa có GET /products/{id}: màn hình sửa nhận sản phẩm từ danh sách (history.state) để có giá trị và phiên bản If-Match.
 */
@Component({
  selector: 'xnk-product-form-page',
  imports: [ReactiveFormsModule, RouterLink, TopbarComponent, NzButtonModule, NzInputModule, NzSelectModule],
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
      .actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        max-width: 720px;
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="breadcrumb()" />

    <h1 class="page-title">{{ isEdit() ? name() || newTitle : newTitle }}</h1>

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không có dữ liệu chi tiết cho sản phẩm này. Mở sản phẩm từ danh sách để sửa.') }}
      </p>
      <p><a class="link" routerLink="/products" i18n>{{ i18n.t('Về danh sách sản phẩm') }}</a></p>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" class="card" novalidate>
        <label class="field">
          <span i18n>{{ i18n.t('Mã SKU') }}</span>
          <input nz-input formControlName="sku" maxlength="60" />
          @if (form.controls.sku.touched && form.controls.sku.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập mã SKU.') }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Tên sản phẩm') }}</span>
          <input nz-input formControlName="name" maxlength="200" />
          @if (form.controls.name.touched && form.controls.name.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập tên sản phẩm.') }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Đơn vị tính') }}</span>
          <input nz-input formControlName="unit" maxlength="20" />
          @if (form.controls.unit.touched && form.controls.unit.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập đơn vị tính.') }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Mã HS') }}</span>
          <nz-select
            formControlName="hsCode"
           nzShowSearch
           nzServerSearch
            [nzOptions]="hsOptions()"
            (nzOnSearch)="searchHs($event)"
            [nzPlaceHolder]="hsPlaceholder"
            [attr.aria-label]="i18n.t('Mã HS')"
          />
          @if (form.controls.hsCode.touched && form.controls.hsCode.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Chọn mã HS.') }}</small>
          }
        </label>

        @if (isEdit()) {
          <label class="field">
            <span i18n>{{ i18n.t('Trạng thái') }}</span>
            <nz-select formControlName="status" [nzOptions]="statusOptions" [attr.aria-label]="i18n.t('Trạng thái')" />
          </label>
        }
      </form>

      <div class="actions">
        <a nz-button nzType="default" routerLink="/products" i18n>{{ i18n.t('Hủy') }}</a>
        @if (canManage()) {
          <button nz-button nzType="primary" type="button" [disabled]="saving()" (click)="save()" i18n>{{ i18n.t('Lưu') }}</button>
        }
      </div>
    }
  `,
})
export class ProductFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi mở /products/:id. Không có khi tạo mới. */
  readonly id = input<string>();

  private readonly api = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly newTitle = xnkT('Thêm sản phẩm');
  readonly hsPlaceholder = xnkT('Tìm mã HS');
  readonly statusOptions = [
    { label: xnkT('Đang dùng'), value: 'ACTIVE' },
    { label: xnkT('Ngừng dùng'), value: 'INACTIVE' },
  ];

  /** Khóa idempotency giữ nguyên qua các lần lưu lại (api-conventions mục 5). */
  private readonly idempotencyKey = crypto.randomUUID();

  readonly canManage = computed(() => this.access.hasPermission('product:manage'));
  readonly isEdit = computed(() => this.id() !== undefined);
  readonly name = signal('');
  readonly breadcrumb = computed(() => [xnkT('Danh mục'), xnkT('Sản phẩm'), this.isEdit() ? this.name() || this.newTitle : this.newTitle]);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly hsOptions = signal<{ label: string; value: string }[]>([]);

  readonly form = this.fb.group({
    sku: this.fb.control('', [Validators.required, Validators.maxLength(60)]),
    name: this.fb.control('', [Validators.required, Validators.maxLength(200)]),
    unit: this.fb.control('', [Validators.required, Validators.maxLength(20)]),
    hsCode: this.fb.control('', Validators.required),
    status: this.fb.control<'ACTIVE' | 'INACTIVE'>('ACTIVE'),
  });

  private etag: string | null = null;
  private productId: string | null = null;

  async ngOnInit(): Promise<void> {
    if (!this.canManage()) {
      this.form.disable();
    }
    if (this.isEdit()) {
      const seeded = (history.state as { product?: ProductItem } | null)?.product;
      if (!seeded || seeded.id !== this.id()) {
        this.loadError.set(true);
      } else {
        this.productId = seeded.id ?? null;
        this.etag = seeded.version !== undefined ? String(seeded.version) : null;
        this.name.set(seeded.name);
        this.form.patchValue({
          sku: seeded.sku,
          name: seeded.name,
          unit: seeded.unit,
          hsCode: seeded.hsCode,
          status: seeded.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        });
        this.hsOptions.set([{ label: seeded.hsCode, value: seeded.hsCode }]);
      }
    }
    await this.searchHs('');
  }

  async searchHs(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.listHsCodes(term.trim(), 20));
      const options: HsCodeOption[] = page.items;
      const current = this.form.controls.hsCode.value;
      const merged = options.map((h) => ({ label: h.description ? `${h.code} · ${h.description}` : h.code, value: h.code }));
      if (current && !merged.some((o) => o.value === current)) {
        merged.unshift({ label: current, value: current });
      }
      this.hsOptions.set(merged);
    } catch {
      // Tìm mã HS lỗi không chặn lưu; người dùng vẫn giữ mã đang chọn.
    }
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
      const v = this.form.getRawValue();
      const body: ProductItem = {
        sku: v.sku.trim(),
        name: v.name.trim(),
        unit: v.unit.trim(),
        hsCode: v.hsCode,
      };
      if (this.isEdit()) {
        if (!this.etag || !this.productId) {
          throw new Error('ETAG_MISSING');
        }
        body.status = v.status;
        await firstValueFrom(this.api.updateProduct(this.productId, this.etag, body));
      } else {
        await firstValueFrom(this.api.createProduct(body, this.idempotencyKey));
      }
      this.message.success(xnkT('Đã lưu sản phẩm.'));
      void this.router.navigateByUrl('/products');
    } catch (err) {
      this.message.error(productSaveErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
