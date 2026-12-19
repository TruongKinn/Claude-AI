import { NgClass } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

import { xnkT } from '../i18n/xnk-i18n';
/** Nhóm trạng thái chứng từ; khớp với lớp .xnk-status--<tone> trong _theme.scss. */
export type StatusTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface DataTableColumn<T> {
  /** Khóa thuộc tính của dòng; dùng khi không có format. */
  key: keyof T & string;
  title: string;
  /** Định dạng hiển thị, ví dụ tiền hoặc ngày. */
  format?: (row: T) => string;
  /** Cột số (tiền, số lượng): căn phải, chữ số đều nhau để đọc dọc được. */
  numeric?: boolean;
  /** Cột trạng thái: hiện văn bản kèm nhãn màu nhạt theo nhóm trả về. */
  tone?: (row: T) => StatusTone;
}

/**
 * Bảng dữ liệu có phân trang theo con trỏ (cursor), theo contracts/api-conventions.md mục 4.
 * Bảng không tự gọi API: phát pageChange với cursor cần tải. Cursor null là trang đầu.
 * Gọi reset() khi bộ lọc đổi để quay về trang đầu.
 */
@Component({
  selector: 'xnk-data-table',
  imports: [NgClass, NzTableModule, NzButtonModule],
  styles: `
    td {
      white-space: nowrap;
    }
  `,
  template: `
    <div class="xnk-surface">
      <nz-table
        [nzData]="rows()"
        [nzLoading]="loading()"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
        nzSize="middle"
      >
        <thead>
          <tr>
            @for (col of columns(); track col.key) {
              <th [class.xnk-num]="col.numeric">{{ col.title }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track $index) {
            <tr>
              @for (col of columns(); track col.key) {
                <td [class.xnk-num]="col.numeric">
                  @if (col.tone) {
                    <span class="xnk-status" [ngClass]="'xnk-status--' + col.tone(row)">{{ cellText(row, col) }}</span>
                  } @else {
                    {{ cellText(row, col) }}
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </nz-table>
    </div>
    <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px">
      <button nz-button type="button" [disabled]="!hasPrevious() || loading()" (click)="previous()">
        {{ previousLabel() }}
      </button>
      <button nz-button type="button" [disabled]="!nextCursor() || loading()" (click)="next()">
        {{ nextLabel() }}
      </button>
    </div>
  `,
})
export class DataTableComponent<T extends object> {
  readonly columns = input.required<readonly DataTableColumn<T>[]>();
  readonly rows = input<readonly T[]>([]);
  readonly nextCursor = input<string | null>(null);
  readonly loading = input(false);
  readonly previousLabel = input(xnkT('Trước'));
  readonly nextLabel = input('Sau');
  readonly pageChange = output<string | null>();

  /** Con trỏ của các trang trước; phần tử cuối là trang ngay trước trang hiện tại. */
  private readonly history = signal<(string | null)[]>([]);
  private readonly currentCursor = signal<string | null>(null);
  readonly hasPrevious = computed(() => this.history().length > 0);

  next(): void {
    const cursor = this.nextCursor();
    if (!cursor) {
      return;
    }
    this.history.update((h) => [...h, this.currentCursor()]);
    this.currentCursor.set(cursor);
    this.pageChange.emit(cursor);
  }

  previous(): void {
    const h = this.history();
    if (h.length === 0) {
      return;
    }
    const cursor = h[h.length - 1] ?? null;
    this.history.set(h.slice(0, -1));
    this.currentCursor.set(cursor);
    this.pageChange.emit(cursor);
  }

  /** Quay về trang đầu (ví dụ khi bộ lọc đổi). Không phát sự kiện. */
  reset(): void {
    this.history.set([]);
    this.currentCursor.set(null);
  }

  cellText(row: T, col: DataTableColumn<T>): string {
    if (col.format) {
      return col.format(row);
    }
    const value = row[col.key];
    return value === null || value === undefined ? '' : String(value);
  }
}
