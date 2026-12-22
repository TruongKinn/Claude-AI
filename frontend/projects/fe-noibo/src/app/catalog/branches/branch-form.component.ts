import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { firstValueFrom } from 'rxjs';
import {
  AccessContextStore,
  TopbarComponent,
  serverValidationDetail,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { BranchItem, BranchWriteBody } from '../../master-data/models';

/** Thông báo lỗi lưu chi nhánh theo mã HTTP. */
export function branchSaveErrorMessage(err: unknown): string {
  const status = (err as { status?: number } | null)?.status;
  switch (status) {
    case 403:
      return xnkT('Bạn không có quyền lưu chi nhánh.');
    case 409:
      return xnkT('Chi nhánh đã được người khác sửa. Mở lại từ danh sách rồi thử lại.');
    case 422:
      return (
        serverValidationDetail(err) ??
        xnkT('Dữ liệu chưa hợp lệ. Kiểm tra mã chi nhánh và múi giờ.')
      );
    default:
      return xnkT('Không lưu được. Thử lại sau.');
  }
}

/**
 * Tạo (/branches/new) hoặc sửa (/branches/:id) chi nhánh. Cần branch:manage (chỉ QUAN_TRI theo permissions.md).
 * Mã chi nhánh không đổi sau khi tạo nên ô mã bị khóa khi sửa. Màn hình sửa nhận chi nhánh từ danh sách (history.state) để có If-Match.
 */
@Component({
  selector: 'xnk-branch-form-page',
  imports: [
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
        {{
          i18n.t('Không có dữ liệu chi tiết cho chi nhánh này. Mở chi nhánh từ danh sách để sửa.')
        }}
      </p>
      <p>
        <a class="link" routerLink="/branches" i18n>{{ i18n.t('Về danh sách chi nhánh') }}</a>
      </p>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" class="card" novalidate>
        <label class="field">
          <span i18n>{{ i18n.t('Mã chi nhánh') }}</span>
          <input nz-input formControlName="code" maxlength="20" />
          @if (form.controls.code.touched && form.controls.code.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập mã chi nhánh.') }}</small>
          }
          @if (isEdit()) {
            <small class="muted" i18n>{{ i18n.t('Mã chi nhánh không đổi sau khi tạo.') }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Tên chi nhánh') }}</span>
          <input nz-input formControlName="name" maxlength="200" />
          @if (form.controls.name.touched && form.controls.name.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập tên chi nhánh.') }}</small>
          }
        </label>

        <label class="field">
          <span i18n>{{ i18n.t('Múi giờ') }}</span>
          <input
            nz-input
            formControlName="timezone"
            maxlength="64"
            placeholder="Asia/Ho_Chi_Minh"
          />
          @if (form.controls.timezone.touched && form.controls.timezone.invalid) {
            <small class="error" role="alert" i18n>{{
              i18n.t('Nhập múi giờ, ví dụ Asia/Ho_Chi_Minh.')
            }}</small>
          }
        </label>

        <label class="field">
          <span>{{ i18n.t('Nước') }}</span>
          <nz-select
            formControlName="countryCode"
            [nzOptions]="countryOptions"
            [attr.aria-label]="i18n.t('Nước')"
          />
        </label>

        @if (isEdit()) {
          <label class="field">
            <span i18n>{{ i18n.t('Trạng thái') }}</span>
            <nz-select
              formControlName="status"
              [nzOptions]="statusOptions"
              [attr.aria-label]="i18n.t('Trạng thái')"
            />
          </label>
        }
      </form>

      <div class="actions">
        <a nz-button nzType="default" routerLink="/branches" i18n>{{ i18n.t('Hủy') }}</a>
        @if (canManage()) {
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="saving()"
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
export class BranchFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi mở /branches/:id. Không có khi tạo mới. */
  readonly id = input<string>();

  private readonly api = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly newTitle = xnkT('Thêm chi nhánh');
  readonly statusOptions = [
    { label: xnkT('Đang hoạt động'), value: 'ACTIVE' },
    { label: xnkT('Ngừng hoạt động'), value: 'INACTIVE' },
  ];

  readonly countryOptions = [
    { label: xnkT('Việt Nam'), value: 'VN' },
    { label: xnkT('Hàn Quốc'), value: 'KR' },
    { label: xnkT('Trung Quốc'), value: 'CN' },
    { label: xnkT('Hoa Kỳ'), value: 'US' },
  ];

  /** Khóa idempotency giữ nguyên qua các lần lưu lại (api-conventions mục 5). */
  private readonly idempotencyKey = crypto.randomUUID();

  readonly canManage = computed(() => this.access.hasPermission('branch:manage'));
  readonly isEdit = computed(() => this.id() !== undefined);
  readonly name = signal('');
  readonly breadcrumb = computed(() => [
    xnkT('Danh mục'),
    xnkT('Chi nhánh'),
    this.isEdit() ? this.name() || this.newTitle : this.newTitle,
  ]);
  readonly loadError = signal(false);
  readonly saving = signal(false);

  readonly form = this.fb.group({
    code: this.fb.control('', [Validators.required, Validators.maxLength(20)]),
    name: this.fb.control('', [Validators.required, Validators.maxLength(200)]),
    timezone: this.fb.control('Asia/Ho_Chi_Minh', [Validators.required, Validators.maxLength(64)]),
    countryCode: this.fb.control('VN', [Validators.required]),
    status: this.fb.control<'ACTIVE' | 'INACTIVE'>('ACTIVE'),
  });

  private etag: string | null = null;
  private branchId: string | null = null;

  ngOnInit(): void {
    if (!this.canManage()) {
      this.form.disable();
    }
    if (this.isEdit()) {
      const seeded = (history.state as { branch?: BranchItem } | null)?.branch;
      if (!seeded || seeded.id !== this.id()) {
        this.loadError.set(true);
        return;
      }
      this.branchId = seeded.id ?? null;
      this.etag = seeded.version !== undefined ? String(seeded.version) : null;
      this.name.set(seeded.name);
      this.form.controls.code.disable();
      this.form.patchValue({
        code: seeded.code,
        name: seeded.name,
        timezone: seeded.timezone,
        countryCode: seeded.countryCode ?? 'VN',
        status: seeded.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });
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
      const body: BranchWriteBody = {
        code: v.code.trim().toUpperCase(),
        name: v.name.trim(),
        timezone: v.timezone.trim(),
        countryCode: v.countryCode,
      };
      if (this.isEdit()) {
        if (!this.etag || !this.branchId) {
          throw new Error('ETAG_MISSING');
        }
        body.status = v.status;
        await firstValueFrom(this.api.updateBranch(this.branchId, this.etag, body));
      } else {
        body.status = v.status;
        await firstValueFrom(this.api.createBranch(body, this.idempotencyKey));
      }
      this.message.success(xnkT('Đã lưu chi nhánh.'));
      void this.router.navigateByUrl('/branches');
    } catch (err) {
      this.message.error(branchSaveErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
