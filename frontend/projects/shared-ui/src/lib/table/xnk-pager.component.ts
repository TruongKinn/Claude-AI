import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';

import { PAGE_SIZE_OPTIONS } from '../forms/page-size.component';
import { XnkI18n } from '../i18n/xnk-i18n';

/**
 * Phân trang kiểu Ant Design cho danh sách có tổng số dòng (offset):
 * số trang, chọn số dòng mỗi trang, ô nhảy trang, "Tổng N mục".
 * Trang bắt đầu từ 0 (như API); nz-pagination đếm từ 1 nên được quy đổi ở đây.
 */
@Component({
  selector: 'xnk-pager',
  imports: [NzPaginationModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-pagination
      class="xnk-pager"
      [nzPageIndex]="page() + 1"
      [nzPageSize]="size()"
      [nzTotal]="total()"
      [nzPageSizeOptions]="pageSizeOptions"
      [nzShowSizeChanger]="true"
      [nzShowQuickJumper]="true"
      [nzShowTotal]="totalTpl"
      (nzPageIndexChange)="pageChange.emit($event - 1)"
      (nzPageSizeChange)="sizeChange.emit($event)"
    />
    <ng-template #totalTpl let-total>{{ i18n.t('Tổng {total} mục', { total }) }}</ng-template>
  `,
  styles: `
    .xnk-pager {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      margin-top: var(--xnk-space-3);
    }
  `,
})
export class XnkPagerComponent {
  protected readonly i18n = inject(XnkI18n);
  /** Trang hiện tại, bắt đầu từ 0. */
  readonly page = input<number>(0);
  readonly size = input<number>(20);
  readonly total = input<number>(0);
  readonly pageChange = output<number>();
  readonly sizeChange = output<number>();
  protected readonly pageSizeOptions: number[] = [...PAGE_SIZE_OPTIONS];
}
