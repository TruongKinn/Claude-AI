import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { MasterService } from 'api-client';
import { AccessContextStore } from '../access/access-context.store';

export type CurrentUser = MasterService.CurrentUser;

export const AVATAR_URL = '/api/master/v1/me/avatar';
export const AVATAR_MAX_BYTES = 20 * 1024 * 1024;
export const AVATAR_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/** Kiểm tra tệp ảnh phía trình duyệt để báo lỗi sớm. Backend vẫn kiểm tra lại theo nội dung. Trả null khi hợp lệ. */
export function validateAvatarFile(file: { type: string; size: number }): 'type' | 'size' | null {
  if (!AVATAR_TYPES.includes(file.type)) {
    return 'type';
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return 'size';
  }
  return null;
}

/**
 * Ảnh đại diện của người đăng nhập. Ảnh được tải qua HttpClient (có token) rồi đổi thành object URL,
 * vì thẻ img không gửi được Bearer token.
 */
@Injectable({ providedIn: 'root' })
export class AccountAvatarService {
  private readonly http = inject(HttpClient);
  private readonly store = inject(AccessContextStore);

  private readonly _url = signal<string | null>(null);
  readonly url = this._url.asReadonly();

  /** Khóa của ảnh đang có (thời điểm cập nhật). Đổi khóa thì tải lại ảnh. */
  private loadedKey: string | null = null;

  /** Đồng bộ với người dùng hiện tại: tải ảnh khi có ảnh mới, thu hồi URL cũ khi không còn ảnh. */
  sync(user: CurrentUser | null): void {
    const key = user?.avatarUpdatedAt ?? null;
    if (key === this.loadedKey) {
      return;
    }
    this.loadedKey = key;
    this.revoke();
    if (!key) {
      return;
    }
    this.http.get(AVATAR_URL, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        if (this.loadedKey === key) {
          this._url.set(URL.createObjectURL(blob));
        }
      },
      error: () => {
        if (this.loadedKey === key) {
          this.loadedKey = null;
        }
      },
    });
  }

  /** Tải ảnh mới lên. Ném lỗi khi backend từ chối. */
  async upload(file: File): Promise<CurrentUser> {
    const body = new FormData();
    body.append('file', file, file.name);
    const user = await firstValueFrom(this.http.put<CurrentUser>(AVATAR_URL, body));
    this.applyUser(user);
    return user;
  }

  /** Xóa ảnh hiện tại. */
  async remove(): Promise<CurrentUser> {
    const user = await firstValueFrom(this.http.delete<CurrentUser>(AVATAR_URL));
    this.applyUser(user);
    return user;
  }

  private applyUser(user: CurrentUser): void {
    this.store.setUser(user);
    this.sync(user);
  }

  private revoke(): void {
    const current = this._url();
    if (current) {
      URL.revokeObjectURL(current);
    }
    this._url.set(null);
  }
}
