import { Component, OnInit, ViewContainerRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { initialFiltersFrom } from '../../shared/query-filters';
import {
  FilterBarComponent,
  FilterDef,
  FilterValues,
  HasPermissionDirective,
  TopbarComponent,
  XnkIconButtonComponent,
  XnkPageSizeComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { LOGISTICS_API } from '../logistics.api';
import type {
  DocumentItem,
  DocumentQuery,
  DocumentStatus,
  DocumentType,
} from '../logistics.models';
import { isPartnerDocument } from './document.logic';
import { DocumentDetailComponent, type DocumentDetailModalData } from './document-detail.component';
import { NzModalService } from 'ng-zorro-antd/modal';
import {
  documentStatusLabel,
  documentStatusTone,
  documentTypeLabel,
  type LogisticsTone,
} from '../logistics-labels';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;
const DOCUMENT_STATUSES: readonly DocumentStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'SUPERSEDED',
];
const DOCUMENT_TYPES: readonly DocumentType[] = [
  'COMMERCIAL_INVOICE',
  'PACKING_LIST',
  'BILL_OF_LADING',
  'AIR_WAYBILL',
  'CERTIFICATE_OF_ORIGIN',
  'CUSTOMS_DECLARATION',
];

/** Đổi bộ lọc chuỗi sang tham số API. Giá trị lạ bị bỏ, không gửi lên server. */
export function toDocumentQuery(values: FilterValues): DocumentQuery {
  const status = DOCUMENT_STATUSES.find((s) => s === values['status']);
  const type = DOCUMENT_TYPES.find((t) => t === values['type']);
  return { status, type };
}

/** Danh sách chứng từ (document:read). Đối tác chỉ thấy chứng từ của mình; backend áp phạm vi. */
@Component({
  selector: 'xnk-document-list-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    XnkIconButtonComponent,
    XnkPageSizeComponent,
    RouterLink,
    TopbarComponent,
    FilterBarComponent,
    HasPermissionDirective,
  ],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Chứng từ')]">
      <div xnkActions>
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'document:create'"
          routerLink="/documents/new"
          i18n
          >{{ i18n.t('Tạo chứng từ') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Chứng từ') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Người lập không được tự duyệt chứng từ của mình. Tệp phải được quét sạch trước khi nộp.'
        )
      }}
    </p>

    <div class="toolbar">
      <xnk-filter-bar
        [filters]="filters"
        [initial]="initialFilters"
        (filtersChange)="onFilters($event)"
      />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được danh sách chứng từ. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table
        nzSize="small"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
        [nzTemplateMode]="true"
      >
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Số chứng từ') }}</th>
            <th scope="col" i18n>{{ i18n.t('Loại') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col" i18n>{{ i18n.t('Số tệp') }}</th>
            <th scope="col" i18n>{{ i18n.t('Phiên bản') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (d of rows(); track d.id) {
            <tr>
              <td>
                {{ d.no }}
                @if (isPartner(d)) {
                  <span class="xnk-status xnk-status--pending" i18n>{{
                    i18n.t('Đối tác nộp')
                  }}</span>
                }
              </td>
              <td>{{ typeText(d.type) }}</td>
              <td>{{ partners.name(d.partnerId) }}</td>
              <td>
                <span
                  class="xnk-status"
                  [class]="'xnk-status xnk-status--' + statusTone(d.status)"
                  >{{ statusText(d.status) }}</span
                >
              </td>
              <td class="xnk-num">{{ d.files?.length ?? 0 }}</td>
              <td class="xnk-num">{{ d.currentVersion ?? 1 }}</td>
              <td class="actions">
                <a xnkIconBtn="eye" [label]="i18n.t('Xem chứng từ')" (click)="openDetail(d.id)"></a>
                @if (d.status === 'DRAFT' && !isPartner(d)) {
                  <ng-container *xnkHasPermission="'document:update'"
                    ><a
                      xnkIconBtn="edit"
                      [label]="i18n.t('Sửa chứng từ')"
                      [routerLink]="['/documents', d.id, 'edit']"
                    ></a
                  ></ng-container>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="7" class="state" i18n>{{ i18n.t('Không có chứng từ phù hợp.') }}</td>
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
        [disabled]="!pager.hasPrevious || loading()"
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
export class DocumentListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  protected readonly isPartner = isPartnerDocument;
  private readonly api = inject(LOGISTICS_API);
  private readonly modal = inject(NzModalService);
  /** Injector của khu vực chứng từ (có LOGISTICS_API) để popup chi tiết resolve được dịch vụ. */
  private readonly viewContainer = inject(ViewContainerRef, { optional: true });
  readonly partners = inject(PartnerDirectory);

  readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);
  private readonly working = inject(WorkingBranchStore);
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;
  readonly rows = signal<DocumentItem[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);

  /** Bộ lọc đến từ đường dẫn (bảng điều khiển): giá trị lạ bị bỏ khi đổi sang tham số API. */
  readonly initialFilters: FilterValues = initialFiltersFrom(
    inject(ActivatedRoute).snapshot.queryParamMap,
    ['status'],
  );
  private query: DocumentQuery = toDocumentQuery(this.initialFilters);

  readonly filters: FilterDef[] = [
    {
      key: 'status',
      label: xnkT('Trạng thái'),
      type: 'select',
      options: DOCUMENT_STATUSES.map((s) => ({ label: documentStatusLabel(s), value: s })),
    },
    {
      key: 'type',
      label: xnkT('Loại chứng từ'),
      type: 'select',
      options: DOCUMENT_TYPES.map((t) => ({ label: documentTypeLabel(t), value: t })),
    },
  ];

  constructor() {
    onWorkingBranchChange(() => {
      this.pager.reset();
      this.load();
    });
  }

  ngOnInit(): void {
    this.partners.load();
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.query = toDocumentQuery(values);
    this.pager.reset();
    this.load();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.pager.reset();
    this.load();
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

  /** Mở chi tiết chứng từ trong popup, danh sách và bộ lọc giữ nguyên. */
  openDetail(id: string): void {
    const data: DocumentDetailModalData = { id };
    this.modal.create({
      nzContent: DocumentDetailComponent,
      nzViewContainerRef: this.viewContainer ?? undefined,
      nzData: data,
      nzFooter: null,
      nzWidth: 1000,
      nzMaskClosable: true,
      nzClosable: true,
    });
  }

  statusText(status: DocumentStatus): string {
    return documentStatusLabel(status);
  }

  statusTone(status: DocumentStatus): LogisticsTone {
    return documentStatusTone(status);
  }

  typeText(type: DocumentType): string {
    return documentTypeLabel(type);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .listDocuments({
        ...this.query,
        branchId: this.working.selectedId() ?? undefined,
        cursor: this.pager.cursor ?? undefined,
        limit: this.pageSize(),
      })
      .subscribe({
        next: (page) => {
          this.rows.set(page.items);
          this.nextCursor.set(page.nextCursor);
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
