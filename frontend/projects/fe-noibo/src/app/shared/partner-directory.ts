import { Injectable, inject, signal } from '@angular/core';
import { MASTER_DATA_API } from '../master-data/master-data.api';

/** Tên đối tác theo id để hiển thị (bảng và chi tiết). Id chưa có tên thì hiện nguyên id rút gọn. */
@Injectable({ providedIn: 'root' })
export class PartnerDirectory {
  private readonly master = inject(MASTER_DATA_API);
  private readonly names = signal<ReadonlyMap<string, string>>(new Map());

  /** Nạp danh sách đối tác (một trang đủ cho danh mục nội bộ). Lỗi giữ nguyên tên rỗng. */
  load(): void {
    this.master.listPartners({ limit: 100 }).subscribe({
      next: (page) => this.names.set(new Map(page.items.map((p) => [p.id, p.name]))),
      error: () => this.names.set(new Map()),
    });
  }

  name(id: string | null | undefined): string {
    if (!id) {
      return '—';
    }
    return this.names().get(id) ?? id.slice(0, 8);
  }

  /** Lựa chọn cho ô chọn đối tác. */
  options(): { label: string; value: string }[] {
    return [...this.names().entries()].map(([value, label]) => ({ label, value }));
  }
}
