import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
import { UserScopeEditorComponent } from './user-scope-editor.component';
import { cleanScopeSet, isEmptyScopeSet } from './scope-set.logic';
import type {
  CurrencyItem,
  UserUpdateBody,
  ScopeSetBody,
  PartnerItem,
  BranchItem,
  RoleItem,
} from '../../master-data/models';

/** Tập vai trò đã đổi so với bản đọc về (so sánh không phụ thuộc thứ tự). */
export function rolesChanged(before: readonly string[], after: readonly string[]): boolean {
  const a = [...before].sort().join('|');
  const b = [...after].sort().join('|');
  return a !== b;
}

/** Thông báo lỗi lưu theo mã HTTP. Lỗi chi tiết nằm trong problem details của interceptor. */
export function userSaveErrorMessage(err: unknown): string {
  const status = (err as { status?: number } | null)?.status;
  switch (status) {
    case 403:
      return xnkT('Bạn không có quyền lưu người dùng này.');
    case 409:
      return xnkT('Dữ liệu đã được người khác thay đổi. Tải lại trang rồi thử lại.');
    case 422:
      return (
        serverValidationDetail(err) ??
        xnkT('Dữ liệu chưa hợp lệ. Kiểm tra vai trò, phạm vi và hạn mức.')
      );
    default:
      return xnkT('Không lưu được. Thử lại sau.');
  }
}

/**
 * Tạo mới (/users/new) hoặc xem, sửa (/users/:id) người dùng.
 * Tạo: POST rồi gán vai trò và phạm vi nếu có. Sửa: PATCH với If-Match, rồi PUT vai trò và phạm vi nếu đã đổi.
 * Phạm vi chỉ được lưu khi người dùng đã chỉnh trong form (contract thay toàn bộ, không có GET phạm vi).
 */
@Component({
  selector: 'xnk-user-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TopbarComponent,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    UserScopeEditorComponent,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      nz-select,
      input[nz-input] {
        width: 100%;
      }
      .card {
        max-width: 960px;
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
        max-width: 960px;
      }
      .form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        column-gap: var(--xnk-space-4);
      }
      .field--wide {
        grid-column: 1 / -1;
      }
      .banner {
        margin: 0 0 var(--xnk-space-4);
        padding: 10px 12px;
        border-radius: var(--xnk-radius-sm);
        background: var(--xnk-status-pending-bg);
        color: var(--xnk-status-pending-fg);
        font-size: var(--xnk-text-sm);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="breadcrumb()" />

    <h1 class="page-title">{{ isEdit() ? title() : newTitle }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Vai trò, phạm vi và hạn mức quyết định người dùng được làm gì và thấy gì.') }}
    </p>

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được người dùng. Thử lại sau.') }}
      </p>
    }

    @if (!loading() && !loadError()) {
      <form [formGroup]="form" (ngSubmit)="save()" class="card form-grid" novalidate>
        <div class="field">
          <span i18n>{{ i18n.t('Khu vực') }}</span>
          <nz-select
            formControlName="realm"
            [nzOptions]="realmOptions"
            [attr.aria-label]="i18n.t('Khu vực')"
          />
        </div>

        <div class="field">
          <span i18n>Email</span>
          <input
            nz-input
            formControlName="email"
            type="email"
            autocomplete="off"
            [attr.aria-label]="i18n.t('Email')"
          />
          @if (form.controls.email.touched && form.controls.email.invalid) {
            <small class="error" role="alert" i18n>{{
              i18n.t('Email chưa đúng định dạng.')
            }}</small>
          }
        </div>

        <div class="field">
          <span i18n>{{ i18n.t('Họ tên') }}</span>
          <input
            nz-input
            formControlName="fullName"
            maxlength="200"
            [attr.aria-label]="i18n.t('Họ tên')"
          />
          @if (form.controls.fullName.touched && form.controls.fullName.invalid) {
            <small class="error" role="alert" i18n>{{ i18n.t('Nhập họ tên.') }}</small>
          }
        </div>

        <div class="field">
          <span i18n>{{ i18n.t('Ngôn ngữ') }}</span>
          <nz-select
            formControlName="locale"
            [nzOptions]="localeOptions"
            [attr.aria-label]="i18n.t('Ngôn ngữ')"
          />
        </div>

        @if (isEdit()) {
          <div class="field">
            <span i18n>{{ i18n.t('Trạng thái') }}</span>
            <nz-select
              formControlName="status"
              [nzOptions]="statusOptions"
              [attr.aria-label]="i18n.t('Trạng thái')"
            />
          </div>
        }

        @if (realm() === 'PARTNER') {
          <div class="field">
            <span i18n>{{ i18n.t('Đối tác') }}</span>
            <nz-select
              formControlName="partnerId"
              [nzOptions]="partnerOptions()"
              [nzPlaceHolder]="partnerPlaceholder"
              [attr.aria-label]="i18n.t('Đối tác')"
            />
            @if (partnerMissing()) {
              <small class="error" role="alert" i18n>{{
                i18n.t('Tài khoản đối tác bắt buộc có đối tác.')
              }}</small>
            }
          </div>
        }

        <div class="field field--wide">
          <span i18n>{{ i18n.t('Vai trò') }}</span>
          <nz-select
            formControlName="roles"
            nzMode="multiple"
            [nzOptions]="roleOptions()"
            [nzPlaceHolder]="rolePlaceholder"
            [attr.aria-label]="i18n.t('Vai trò')"
          />
        </div>
      </form>

      @if (canManage()) {
        <section class="card" aria-labelledby="scope-title">
          <h2 id="scope-title" class="page-title" style="font-size: var(--xnk-text-md)" i18n>
            {{ i18n.t('Phạm vi và hạn mức') }}
          </h2>
          <xnk-user-scope-editor
            [branches]="branches()"
            [partners]="partners()"
            [currencies]="currencies()"
            [initial]="initialScopes()"
            (scopesChange)="onScopes($event)"
          />
        </section>
      }

      <div class="actions">
        <a nz-button nzType="default" routerLink="/users" i18n>{{ i18n.t('Hủy') }}</a>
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
export class UserFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi mở /users/:id. Không có khi tạo mới. */
  readonly id = input<string>();

  private readonly api = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly newTitle = xnkT('Thêm người dùng');
  readonly partnerPlaceholder = xnkT('Chọn đối tác');
  readonly rolePlaceholder = xnkT('Chọn vai trò');
  readonly realmOptions = [
    { label: xnkT('Nội bộ'), value: 'INTERNAL' },
    { label: xnkT('Đối tác'), value: 'PARTNER' },
  ];
  readonly localeOptions = [
    { label: xnkT('Tiếng Việt'), value: 'vi' },
    { label: 'English', value: 'en' },
  ];
  readonly statusOptions = [
    { label: xnkT('Đang hoạt động'), value: 'ACTIVE' },
    { label: xnkT('Đã khóa'), value: 'DISABLED' },
  ];

  /** Khóa idempotency giữ nguyên khi người dùng bấm lưu lại sau lỗi mạng (api-conventions mục 5). */
  private readonly idempotencyKey = crypto.randomUUID();

  readonly form = this.fb.group({
    realm: this.fb.control<'INTERNAL' | 'PARTNER'>('INTERNAL', Validators.required),
    email: this.fb.control('', [Validators.required, Validators.email]),
    fullName: this.fb.control('', [Validators.required, Validators.maxLength(200)]),
    locale: this.fb.control<'vi' | 'en'>('vi'),
    partnerId: this.fb.control(''),
    status: this.fb.control<'ACTIVE' | 'DISABLED'>('ACTIVE'),
    roles: this.fb.control<string[]>([]),
  });

  readonly realm = toSignal(this.form.controls.realm.valueChanges, {
    initialValue: this.form.controls.realm.value,
  });
  readonly canManage = computed(() => this.access.hasPermission('user:manage'));
  readonly isEdit = computed(() => this.id() !== undefined);
  readonly title = signal(xnkT('Chi tiết người dùng'));
  readonly breadcrumb = computed(() => [
    xnkT('Quản trị'),
    xnkT('Người dùng'),
    this.isEdit() ? this.title() : this.newTitle,
  ]);

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);

  readonly roles = signal<RoleItem[]>([]);
  readonly partners = signal<PartnerItem[]>([]);
  readonly branches = signal<BranchItem[]>([]);
  readonly currencies = signal<CurrencyItem[]>([]);

  readonly roleOptions = computed(() =>
    this.roles()
      .filter((r) => r.realm === this.realm())
      .map((r) => ({ label: r.name ? `${r.name} (${r.code})` : r.code, value: r.code })),
  );
  readonly partnerOptions = computed(() =>
    this.partners().map((p) => ({ label: `${p.code} · ${p.name}`, value: p.id })),
  );

  private etag: string | null = null;
  private original: { fullName: string; locale: string; status: string; roles: string[] } | null =
    null;
  private scopeDirty = false;
  private latestScopes: ScopeSetBody = {};
  /** Phạm vi hiện có do máy chủ trả về khi mở người dùng; editor dùng để hiển thị đúng trước khi lưu. */
  readonly initialScopes = signal<ScopeSetBody | null>(null);

  /** Khu vực đang có trong form. Chỉ xóa vai trò khi khu vực thật sự đổi, không phải khi control phát lại cùng giá trị. */
  private lastRealm = this.form.controls.realm.value;

  constructor() {
    // Đổi khu vực thì bỏ vai trò đã chọn (vai trò theo khu vực).
    // Khi ô Khu vực render, ng-zorro có thể phát lại cùng giá trị và làm mất vai trò vừa nạp từ máy chủ.
    this.form.controls.realm.valueChanges.pipe(takeUntilDestroyed()).subscribe((realm) => {
      if (realm === this.lastRealm) {
        return;
      }
      this.lastRealm = realm;
      this.form.controls.roles.setValue([]);
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.canManage()) {
      this.form.disable();
    }
    try {
      await this.loadReferenceData();
      if (this.isEdit()) {
        await this.loadUser(this.id() as string);
        this.form.controls.realm.disable();
        this.form.controls.email.disable();
      }
      this.loading.set(false);
    } catch {
      this.loadError.set(true);
      this.loading.set(false);
    }
  }

  /** Tài khoản đối tác phải gắn đối tác (contract: partnerId bắt buộc khi realm = PARTNER). */
  partnerMissing(): boolean {
    return this.realm() === 'PARTNER' && !this.form.controls.partnerId.value;
  }

  onScopes(scopes: ScopeSetBody): void {
    this.scopeDirty = true;
    this.latestScopes = scopes;
  }

  async save(): Promise<void> {
    if (this.saving() || !this.canManage()) {
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid || this.partnerMissing()) {
      return;
    }
    this.saving.set(true);
    try {
      if (this.isEdit()) {
        await this.updateExisting(this.id() as string);
      } else {
        await this.createNew();
      }
      this.message.success(xnkT('Đã lưu người dùng.'));
      void this.router.navigateByUrl('/users');
    } catch (err) {
      this.message.error(userSaveErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  private async createNew(): Promise<void> {
    const v = this.form.getRawValue();
    const created = await firstValueFrom(
      this.api.createUser(
        {
          realm: v.realm,
          email: v.email.trim(),
          fullName: v.fullName.trim(),
          locale: v.locale,
          partnerId: v.realm === 'PARTNER' ? v.partnerId : undefined,
        },
        this.idempotencyKey,
      ),
    );
    if (v.roles.length) {
      await firstValueFrom(this.api.setUserRoles(created.id, v.roles));
    }
    if (this.scopeDirty && !isEmptyScopeSet(this.latestScopes)) {
      await firstValueFrom(this.api.setUserScopes(created.id, this.latestScopes));
    }
  }

  private async updateExisting(id: string): Promise<void> {
    if (!this.etag || !this.original) {
      // Không có ETag thì không thể sửa an toàn (If-Match bắt buộc).
      throw new Error('ETAG_MISSING');
    }
    const v = this.form.getRawValue();
    const patch: UserUpdateBody = {};
    if (v.fullName.trim() !== this.original.fullName) patch.fullName = v.fullName.trim();
    if (v.locale !== this.original.locale) patch.locale = v.locale;
    if (v.status !== this.original.status) patch.status = v.status;
    if (Object.keys(patch).length) {
      await firstValueFrom(this.api.updateUser(id, this.etag, patch));
    }
    if (rolesChanged(this.original.roles, v.roles)) {
      await firstValueFrom(this.api.setUserRoles(id, v.roles));
    }
    if (this.scopeDirty) {
      await firstValueFrom(this.api.setUserScopes(id, cleanScopeSet(this.latestScopes)));
    }
  }

  /** Danh mục tham chiếu: lỗi của một nguồn không chặn cả form (người dùng có thể thiếu quyền một số danh mục). */
  private async loadReferenceData(): Promise<void> {
    const [roles, partners, branches, currencies] = await Promise.all([
      firstValueFrom(this.api.listRoles().pipe(catchError(() => of([] as RoleItem[])))),
      firstValueFrom(
        this.api
          .listPartners({ limit: 100 })
          .pipe(catchError(() => of({ items: [], nextCursor: null }))),
      ),
      firstValueFrom(
        this.api
          .listBranches(0, 100)
          .pipe(catchError(() => of({ items: [], page: 0, size: 100, totalItems: 0 }))),
      ),
      firstValueFrom(this.api.listCurrencies().pipe(catchError(() => of([] as CurrencyItem[])))),
    ]);
    this.roles.set(roles);
    this.partners.set(partners.items);
    this.branches.set(branches.items);
    this.currencies.set(currencies);
  }

  private async loadUser(id: string): Promise<void> {
    const { value, etag } = await firstValueFrom(this.api.getUser(id));
    this.etag = etag;
    this.original = {
      fullName: value.fullName ?? '',
      locale: value.locale ?? 'vi',
      status: value.status,
      roles: [...(value.roles ?? [])],
    };
    this.title.set(value.fullName || value.email);
    this.initialScopes.set(
      value.scopes ?? { branchIds: [], partnerIds: [], currencies: [], contractValueLimits: [] },
    );
    this.form.patchValue({
      realm: value.realm,
      email: value.email,
      fullName: value.fullName ?? '',
      locale: value.locale ?? 'vi',
      partnerId: value.partnerId ?? '',
      status: value.status,
      roles: [...(value.roles ?? [])],
    });
  }
}
