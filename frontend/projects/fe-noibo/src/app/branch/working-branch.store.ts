import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AccessContextStore } from 'shared-ui';
import { MASTER_DATA_API } from '../master-data/master-data.api';
import type { BranchItem } from '../master-data/models';

/** Chi nhánh người dùng được phép (theo scopes.branchIds của /me) và chi nhánh đang làm việc. */
@Injectable({ providedIn: 'root' })
export class WorkingBranchStore {
  private readonly api = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);

  private readonly _allowed = signal<BranchItem[]>([]);
  private readonly _selectedId = signal<string | null>(null);

  readonly allowed = this._allowed.asReadonly();
  readonly selectedId = this._selectedId.asReadonly();
  readonly selected = computed(() => this._allowed().find((b) => b.id === this._selectedId()) ?? null);

  /**
   * Nạp chi nhánh trong phạm vi. Không có phạm vi chi nhánh thì danh sách rỗng (mặc định từ chối, permissions.md mục 4).
   * Chỉ chọn mặc định khi chưa có lựa chọn hợp lệ.
   */
  async load(): Promise<void> {
    const ids = new Set(this.access.user()?.scopes?.branchIds ?? []);
    if (ids.size === 0) {
      this._allowed.set([]);
      this._selectedId.set(null);
      return;
    }
    const page = await firstValueFrom(this.api.listBranches(0, 100)).catch(() => null);
    const allowed = (page?.items ?? []).filter((b) => b.id !== undefined && ids.has(b.id));
    this._allowed.set(allowed);
    if (!allowed.some((b) => b.id === this._selectedId())) {
      this._selectedId.set(allowed[0]?.id ?? null);
    }
  }

  /** Đổi chi nhánh làm việc. Bộ lọc chi nhánh của màn hình chỉ thu hẹp thêm, không mở rộng phạm vi. */
  select(id: string): void {
    if (this._allowed().some((b) => b.id === id)) {
      this._selectedId.set(id);
    }
  }
}
