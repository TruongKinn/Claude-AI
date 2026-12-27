import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import type { Subscription } from 'rxjs';
import {
  FilterBarComponent,
  FilterDef,
  FilterValues,
  HasPermissionDirective,
  TopbarComponent,
  XnkI18n,
  XnkIconButtonComponent,
  XnkPageSizeComponent,
  xnkT,
} from 'shared-ui';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { initialFiltersFrom } from '../../shared/query-filters';
import type { LcItem, LcQuery, LcStatus } from '../models';
import { TRADE_API } from '../trade.api';
import { formatMoney, lcStatusLabel, lcStatusTone } from '../trade-labels';
import { LcDeadlineComponent } from './lc-deadline.component';
import { LcDetailComponent, type LcDetailModalData } from './lc-detail.component';
import { LC_STATUSES, canEditLc } from './lc.logic';

const PAGE_SIZE = 20;

/** Đổi bộ lọc chuỗi sang tham số của API. Trạng thái lạ bị bỏ, không gửi lên server. */
export function toLcQuery(values: FilterValues): LcQuery {
  return {
    status: LC_STATUSES.find((s) => s === values['status']),
    contractId: values['contractId']?.trim() || undefined,
  };
}

/** Danh sách thư tín dụng (lc:read), hạn gần nhất trước (backend sắp). */
@Component({
  selector: 'xnk-lc-list-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    RouterLink,
    FilterBarComponent,
    HasPermissionDirective,
    TopbarComponent,
    XnkIconButtonComponent,
    XnkPageSizeComponent,
    LcDeadlineComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Thư tín dụng (L/C)')]">
      <div xnkActions>
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'lc:manage'"
          routerLink="/letters-of-credit/new"
          i18n
          >{{ i18n.t('Tạo L/C') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Thư tín dụng (L/C)') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Theo dõi hạn giao hàng, hạn xuất trình chứng từ và ngày hết hạn. L/C có hạn gần nhất hiện trước.'
        )
      }}
    </p>

    <div class="toolbar">
      <xnk-filter-bar
        [filters]="filters()"
        [initial]="initialFilters"
        (filtersChange)="onFilters($event)"
      />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được danh sách L/C. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Số L/C') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hợp đồng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
            <th scope="col" i18n>{{ i18n.t('Ngân hàng phát hành') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Giá trị') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hạn gần nhất') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (l of rows(); track l.id) {
            <tr>
              <td>{{ l.lcNo }}</td>
              <td>{{ l.contractNo }}</td>
              <td>{{ partners.name(l.partnerId) }}</td>
              <td>{{ l.issuingBank }}</td>
              <td class="num xnk-num">{{ money(l.amount) }} {{ l.currency }}</td>
              <td><xnk-lc-deadline [lc]="l" /></td>
              <td>
                <span [class]="'xnk-status xnk-status--' + tone(l.status)">{{
                  statusText(l.status)
                }}</span>
              </td>
              <td class="actions">
                <a xnkIconBtn="eye" [label]="i18n.t('Xem L/C')" (click)="openDetail(l.id)"></a>
                @if (canEdit(l.status)) {
                  <ng-container *xnkHasPermission="'lc:manage'"
                    ><a
                      xnkIconBtn="edit"
                      [label]="i18n.t('Sửa L/C')"
                      [routerLink]="['/letters-of-credit', l.id, 'edit']"
                    ></a
                  ></ng-container>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading() && !error()) {
              <tr>
                <td colspan="8" class="state" i18n>{{ i18n.t('Không có L/C phù hợp.') }}</td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button
        nz-button
        nzType="default"
        type="button"
        [disabled]="!canPrevious() || loading()"
        (click)="previous()"
        i18n
      >
        {{ i18n.t('Trước') }}
      </button>
      <button
        nz-button
        nzType="default"
        type="button"
        [disabled]="!nextCursor() || loading()"
        (click)="next()"
        i18n
      >
        Sau
      </button>
    </div>
  `,
})
export class LcListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(TRADE_API);
  readonly partners = inject(PartnerDirectory);
  private readonly working = inject(WorkingBranchStore);
  private readonly modal = inject(NzModalService);

  /** Mở chi tiết L/C trong popup, giữ nguyên danh sách phía sau. */
  openDetail(id: string): void {
    const data: LcDetailModalData = { id };
    this.modal.create({
      nzContent: LcDetailComponent,
      nzData: data,
      nzFooter: null,
      nzWidth: 780,
      nzMaskClosable: true,
      nzClosable: true,
    });
  }
  private readonly pager = new CursorPager();
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;

  readonly rows = signal<LcItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canPrevious = signal(false);
  readonly pageSize = signal(PAGE_SIZE);
  private readonly contractOptions = signal<{ label: string; value: string }[]>([]);

  readonly filters = computed<FilterDef[]>(() => [
    {
      key: 'status',
      label: xnkT('Trạng thái'),
      type: 'select',
      options: LC_STATUSES.map((s) => ({ label: lcStatusLabel(s), value: s })),
    },
    { key: 'contractId', label: xnkT('Hợp đồng'), type: 'select', options: this.contractOptions() },
  ]);
  readonly initialFilters: FilterValues = initialFiltersFrom(
    inject(ActivatedRoute).snapshot.queryParamMap,
    ['status', 'contractId'],
  );
  private query: LcQuery = toLcQuery(this.initialFilters);

  constructor() {
    onWorkingBranchChange(() => this.reset());
  }

  ngOnInit(): void {
    this.partners.load();
    this.api.listContracts({ size: 100 }).subscribe({
      next: (page) =>
        this.contractOptions.set(page.items.map((c) => ({ label: c.no, value: c.id }))),
      error: () => this.contractOptions.set([]),
    });
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.query = toLcQuery(values);
    this.reset();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.reset();
  }

  next(): void {
    const cursor = this.nextCursor();
    if (cursor) {
      this.pager.next(cursor);
      this.load();
    }
  }

  previous(): void {
    this.pager.previous();
    this.load();
  }

  money(value: string): string {
    return formatMoney(value);
  }

  statusText(status: LcStatus): string {
    return lcStatusLabel(status);
  }

  tone(status: LcStatus): string {
    return lcStatusTone(status);
  }

  canEdit(status: LcStatus): boolean {
    return canEditLc(status);
  }

  private reset(): void {
    this.pager.reset();
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .listLettersOfCredit({
        ...this.query,
        branchId: this.working.selectedId() ?? undefined,
        cursor: this.pager.cursor ?? undefined,
        limit: this.pageSize(),
      })
      .subscribe({
        next: (page) => {
          this.rows.set(page.items);
          this.nextCursor.set(page.nextCursor);
          this.canPrevious.set(this.pager.hasPrevious);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.nextCursor.set(null);
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
