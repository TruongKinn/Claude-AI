import { Component, OnInit, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';

import { xnkT } from '../i18n/xnk-i18n';
export interface FilterDef {
  /** Tên tham số truy vấn phẳng, ví dụ 'status' hoặc 'partnerId'. */
  key: string;
  label: string;
  type: 'text' | 'select';
  options?: { label: string; value: string }[];
}

export type FilterValues = Record<string, string>;

/**
 * Thanh lọc theo tham số phẳng (api-conventions mục 4). Chỉ phát giá trị khác rỗng.
 */
@Component({
  selector: 'xnk-filter-bar',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule],
  template: `
    <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">
      @for (f of filters(); track f.key) {
        @if (f.type === 'select') {
          <nz-select
            style="min-width: 180px"
            [ngModel]="values()[f.key] ?? null"
            (ngModelChange)="setValue(f.key, $event)"
            [nzOptions]="f.options ?? []"
            [nzPlaceHolder]="f.label"
           nzAllowClear
          />
        } @else {
          <input
           nz-input
            style="width: 200px"
            [ngModel]="values()[f.key] ?? ''"
            (ngModelChange)="setValue(f.key, $event)"
            [placeholder]="f.label"
            (keyup.enter)="apply()"
          />
        }
      }
      <button nz-button nzType="primary" type="button" (click)="apply()">{{ applyLabel() }}</button>
      <button nz-button type="button" (click)="reset()">{{ resetLabel() }}</button>
    </div>
  `,
})
export class FilterBarComponent implements OnInit {
  readonly filters = input<readonly FilterDef[]>([]);
  readonly applyLabel = input(xnkT('Lọc'));
  readonly resetLabel = input(xnkT('Xóa lọc'));
  readonly filtersChange = output<FilterValues>();

  /** Giá trị lọc ban đầu (ví dụ từ đường dẫn bảng điều khiển); không phát filtersChange, trang tự đọc cùng giá trị. */
  readonly initial = input<FilterValues>({});
  readonly values = signal<FilterValues>({});

  ngOnInit(): void {
    this.values.set({ ...this.initial() });
  }

  setValue(key: string, value: unknown): void {
    const text = value === null || value === undefined ? '' : String(value);
    this.values.update((v) => ({ ...v, [key]: text }));
  }

  apply(): void {
    const out: FilterValues = {};
    for (const [key, value] of Object.entries(this.values())) {
      const trimmed = value.trim();
      if (trimmed !== '') {
        out[key] = trimmed;
      }
    }
    this.filtersChange.emit(out);
  }

  reset(): void {
    this.values.set({});
    this.filtersChange.emit({});
  }
}
