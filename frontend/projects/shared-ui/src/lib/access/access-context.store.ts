import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { MasterService } from 'api-client';

export type CurrentUser = MasterService.CurrentUser;
export type AccessStatus = 'idle' | 'loading' | 'ready' | 'error';

export const CURRENT_USER_URL = '/api/master/v1/me';

/**
 * Quyền và phạm vi của người đăng nhập, lấy từ GET /me.
 * Đây là lớp trải nghiệm (FR-005): ẩn hoặc chặn màn hình, backend vẫn kiểm tra lại mọi thao tác.
 */
@Injectable({ providedIn: 'root' })
export class AccessContextStore {
  private readonly http = inject(HttpClient);

  private readonly _user = signal<CurrentUser | null>(null);
  private readonly _status = signal<AccessStatus>('idle');
  private inFlight: Promise<CurrentUser | null> | null = null;
  private readonly permissionSet = computed(() => new Set(this._user()?.permissions ?? []));

  readonly user = this._user.asReadonly();
  readonly status = this._status.asReadonly();
  readonly isInternal = computed(() => this._user()?.realm === 'INTERNAL');
  readonly isPartner = computed(() => this._user()?.realm === 'PARTNER');

  /** Nạp /me. Các lần gọi đồng thời dùng chung một request. Lỗi trả về null và đặt status 'error'. */
  load(): Promise<CurrentUser | null> {
    this.inFlight ??= this.fetchCurrentUser().finally(() => (this.inFlight = null));
    return this.inFlight;
  }

  /** Cập nhật người dùng sau khi đổi ảnh đại diện (phản hồi PUT/DELETE /me/avatar). */
  setUser(user: CurrentUser): void {
    this._user.set(user);
  }

  hasPermission(permission: string): boolean {
    return this.permissionSet().has(permission);
  }

  hasAllPermissions(permissions: readonly string[]): boolean {
    return permissions.every((p) => this.hasPermission(p));
  }

  hasAnyPermission(permissions: readonly string[]): boolean {
    return permissions.some((p) => this.hasPermission(p));
  }

  clear(): void {
    this._user.set(null);
    this._status.set('idle');
  }

  private async fetchCurrentUser(): Promise<CurrentUser | null> {
    this._status.set('loading');
    try {
      const user = await firstValueFrom(this.http.get<CurrentUser>(CURRENT_USER_URL));
      this._user.set(user);
      this._status.set('ready');
      return user;
    } catch {
      this._user.set(null);
      this._status.set('error');
      return null;
    }
  }
}
