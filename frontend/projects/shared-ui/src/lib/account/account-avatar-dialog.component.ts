import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { AccessContextStore } from '../access/access-context.store';
import { XnkI18n } from '../i18n/xnk-i18n';
import { AccountAvatarService, AVATAR_TYPES, validateAvatarFile } from './account-avatar.service';

/** Hộp thoại đổi hoặc xóa ảnh đại diện của người đăng nhập. */
@Component({
  selector: 'xnk-account-avatar-dialog',
  imports: [NzModalModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="i18n.t('Ảnh đại diện')"
      [nzFooter]="null"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <div class="avatar-dialog">
          <div class="avatar-dialog__preview">
            @if (previewUrl(); as src) {
              <img [src]="src" alt="" />
            } @else if (avatar.url(); as src) {
              <img [src]="src" alt="" />
            } @else {
              <span class="avatar-dialog__initials" aria-hidden="true">{{ initials() }}</span>
            }
          </div>

          <p class="avatar-dialog__hint">{{ i18n.t('Ảnh JPEG, PNG hoặc WebP, tối đa 20 MB.') }}</p>

          <input
            #picker
            type="file"
            class="avatar-dialog__input"
            [attr.accept]="accept"
            (change)="onPicked($event)"
          />

          @if (error(); as message) {
            <p class="avatar-dialog__error" role="alert">{{ message }}</p>
          }

          <div class="avatar-dialog__actions">
            <button
              type="button"
              class="avatar-dialog__btn"
              [disabled]="busy()"
              (click)="picker.click()"
            >
              {{ i18n.t('Chọn ảnh') }}
            </button>
            @if (pendingFile()) {
              <button
                type="button"
                class="avatar-dialog__btn avatar-dialog__btn--primary"
                [disabled]="busy()"
                (click)="save()"
              >
                {{ i18n.t('Lưu ảnh') }}
              </button>
              <button
                type="button"
                class="avatar-dialog__btn"
                [disabled]="busy()"
                (click)="cancelPending()"
              >
                {{ i18n.t('Hủy') }}
              </button>
            } @else if (hasAvatar()) {
              <button
                type="button"
                class="avatar-dialog__btn"
                [disabled]="busy()"
                (click)="remove()"
              >
                {{ i18n.t('Xóa ảnh') }}
              </button>
            }
          </div>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .avatar-dialog {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .avatar-dialog__preview {
      width: 128px;
      height: 128px;
      border-radius: 50%;
      overflow: hidden;
      display: grid;
      place-items: center;
      background: var(--xnk-harbor, #0f5c57);
      color: #fff;
      font-size: 36px;
      font-weight: 600;
    }
    .avatar-dialog__preview img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .avatar-dialog__hint {
      margin: 0;
      font-size: 13px;
      opacity: 0.75;
    }
    .avatar-dialog__input {
      display: none;
    }
    .avatar-dialog__error {
      margin: 0;
      color: var(--xnk-danger, #c62828);
      font-size: 13px;
    }
    .avatar-dialog__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
    }
    .avatar-dialog__btn {
      padding: 6px 14px;
      border: 1px solid var(--xnk-rule, #ccc);
      border-radius: 6px;
      background: transparent;
      cursor: pointer;
    }
    .avatar-dialog__btn--primary {
      background: var(--xnk-harbor, #0f5c57);
      border-color: transparent;
      color: #fff;
    }
    .avatar-dialog__btn:disabled {
      opacity: 0.5;
      cursor: default;
    }
  `,
})
export class AccountAvatarDialogComponent {
  readonly visible = input.required<boolean>();
  readonly closed = output<void>();

  protected readonly i18n = inject(XnkI18n);
  protected readonly avatar = inject(AccountAvatarService);
  private readonly store = inject(AccessContextStore);

  protected readonly accept = AVATAR_TYPES.join(',');
  protected readonly pendingFile = signal<File | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly hasAvatar = computed(() => !!this.store.user()?.avatarUpdatedAt);
  protected readonly initials = computed(() => {
    const parts = (this.store.user()?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    return (
      parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]
    ).toUpperCase();
  });

  constructor() {
    // Mở lại hộp thoại thì bỏ ảnh chưa lưu và thông báo cũ.
    effect(() => {
      if (this.visible()) {
        // untracked: resetPending đọc các signal của chính nó, không được đưa vào phụ thuộc của effect.
        untracked(() => {
          this.resetPending();
          this.error.set(null);
        });
      }
    });
  }

  protected onPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const problem = validateAvatarFile(file);
    if (problem === 'type') {
      this.error.set(this.i18n.t('Chỉ nhận ảnh JPEG, PNG hoặc WebP.'));
      return;
    }
    if (problem === 'size') {
      this.error.set(this.i18n.t('Ảnh vượt quá 20 MB.'));
      return;
    }
    this.resetPending();
    this.error.set(null);
    this.pendingFile.set(file);
    this.previewUrl.set(URL.createObjectURL(file));
  }

  protected async save(): Promise<void> {
    const file = this.pendingFile();
    if (!file) {
      return;
    }
    await this.run(
      () => this.avatar.upload(file),
      this.i18n.t('Không cập nhật được ảnh. Thử lại sau.'),
    );
    this.resetPending();
  }

  protected async remove(): Promise<void> {
    await this.run(() => this.avatar.remove(), this.i18n.t('Không xóa được ảnh. Thử lại sau.'));
  }

  protected cancelPending(): void {
    this.resetPending();
    this.error.set(null);
  }

  protected close(): void {
    this.resetPending();
    this.error.set(null);
    this.closed.emit();
  }

  private async run(action: () => Promise<unknown>, failure: string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch {
      this.error.set(failure);
    } finally {
      this.busy.set(false);
    }
  }

  private resetPending(): void {
    const url = this.previewUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }
    this.previewUrl.set(null);
    this.pendingFile.set(null);
  }
}
