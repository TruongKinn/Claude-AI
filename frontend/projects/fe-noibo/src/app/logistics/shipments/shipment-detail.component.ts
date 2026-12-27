import { NgClass, NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AccessContextStore,
  StatusEvent,
  StatusTimelineComponent,
  TopbarComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalRef, NzModalService, NZ_MODAL_DATA } from 'ng-zorro-antd/modal';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { LOGISTICS_API } from '../logistics.api';
import type {
  ContainerItem,
  ShipmentDocumentCheckResult,
  ShipmentItem,
  ShipmentStatus,
  StatusHistoryItem,
} from '../logistics.models';
import { documentTypeLabel } from '../logistics-labels';
import { documentCheckStateLabel } from './document-check.labels';
import { canCancelShipment, duplicateContainerNos, nextShipmentStatus } from './shipment.logic';
import { ShipmentStorageComponent } from './shipment-storage.component';
import { containersLosingMilestones, instantDateText } from './storage-charge.logic';
import {
  logisticsErrorMessage,
  shipmentModeLabel,
  shipmentStatusLabel,
  shipmentStatusTone,
} from '../logistics-labels';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzInputModule } from 'ng-zorro-antd/input';

interface ContainerRow {
  containerNo: string;
  type: string;
  sealNo: string;
}

/** Dữ liệu truyền vào khi mở chi tiết lô hàng trong popup (danh sách lô hàng). */
export interface ShipmentDetailModalData {
  id: string;
}

/**
 * Chi tiết lô hàng. Dùng hai cách:
 * - Trong popup (mở từ danh sách, id lấy từ NZ_MODAL_DATA): header, KPI, thanh hành động ở footer.
 * - Trang riêng (/shipments/:id, id lấy từ route): có topbar như trước.
 * Container, dòng thời gian và chuyển trạng thái chỉ hiện bước kế tiếp; hủy chỉ trước IN_TRANSIT.
 * Backend kiểm tra lại mọi lần chuyển.
 */
@Component({
  selector: 'xnk-shipment-detail-page',
  imports: [
    NgClass,
    NgTemplateOutlet,
    NzInputModule,
    NzTableModule,
    NzButtonModule,
    FormsModule,
    TopbarComponent,
    StatusTimelineComponent,
    ShipmentStorageComponent,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .modal-head {
        padding-bottom: var(--xnk-space-4);
      }
      .modal-head__no {
        font-family: var(--xnk-font-mono);
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-bottom: 4px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
      }
      .title-row h2 {
        margin: 0;
        font-size: var(--xnk-text-lg);
        font-weight: 700;
      }
      .modal-sub {
        margin-top: 4px;
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: var(--xnk-text-xs);
        font-weight: 500;
        padding: 2px 10px;
        border-radius: 999px;
        background: var(--xnk-surface-muted);
        color: var(--xnk-text-muted);
      }
      .pill--approved {
        background: var(--xnk-status-approved-bg);
        color: var(--xnk-status-approved-fg);
      }
      .pill--pending {
        background: var(--xnk-status-pending-bg);
        color: var(--xnk-status-pending-fg);
      }
      .pill--rejected {
        background: var(--xnk-status-rejected-bg);
        color: var(--xnk-status-rejected-fg);
      }
      .kpis {
        display: flex;
        gap: var(--xnk-space-3);
        margin-bottom: var(--xnk-space-4);
        flex-wrap: wrap;
      }
      .kpi {
        flex: 1 1 180px;
        padding: var(--xnk-space-3) var(--xnk-space-4);
        border-radius: 10px;
        background: var(--xnk-surface-muted);
      }
      .kpi--warn {
        background: var(--xnk-status-pending-bg);
      }
      .kpi__value {
        font-size: var(--xnk-text-lg);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .kpi__hint {
        font-size: var(--xnk-text-xs);
        color: var(--xnk-text-muted);
        margin-top: 2px;
      }
      .kpi--warn .kpi__hint,
      .kpi--warn .kpi__label {
        color: var(--xnk-status-pending-fg);
      }
      .modal-foot {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
        margin: var(--xnk-space-4) calc(var(--xnk-space-6) * -1) calc(var(--xnk-space-4) * -1);
        padding: var(--xnk-space-4) var(--xnk-space-6);
        border-top: 1px solid var(--xnk-rule);
        background: var(--xnk-rule-soft);
      }
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        align-items: start;
        gap: var(--xnk-space-4);
        max-width: 1080px;
        margin-bottom: var(--xnk-space-4);
      }
      /* Hai cột độc lập: cột phải (bộ chứng từ + dòng thời gian) không bị kéo giãn theo cột trái */
      .col {
        display: flex;
        flex-direction: column;
        gap: var(--xnk-space-3);
        min-width: 0;
      }
      /* Thông tin dạng lưới 2 cột, nhãn nhỏ phía trên giá trị: ngắn hơn nhiều so với danh sách dọc */
      .kv-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--xnk-space-3) var(--xnk-space-4);
        margin: 0;
      }
      .kv {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .kv dd.xnk-num {
        text-align: left;
      }
      .kv--wide {
        grid-column: 1 / -1;
      }
      .kv dd {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      .kv-sep {
        grid-column: 1 / -1;
        height: 1px;
        background: var(--xnk-rule);
      }
      .tbl-scroll {
        overflow-x: auto;
      }
      .card__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--xnk-space-3);
        margin-bottom: var(--xnk-space-3);
      }
      .card__head .card__title {
        margin: 0;
      }
      .mode-chip {
        padding: 2px 10px;
        border-radius: 999px;
        font-size: var(--xnk-text-sm);
        font-weight: 600;
        background: var(--xnk-selected);
        color: var(--xnk-text);
        white-space: nowrap;
      }
      .tbl {
        width: 100%;
        border-collapse: collapse;
      }
      .tbl th {
        text-align: left;
        padding: 6px 8px 6px 0;
        font-size: var(--xnk-text-sm);
        font-weight: 500;
        color: var(--xnk-text-muted);
        border-bottom: 1px solid var(--xnk-rule);
      }
      .tbl td {
        padding: 8px 8px 8px 0;
        vertical-align: top;
        border-bottom: 1px solid var(--xnk-rule);
      }
      .tbl tr:last-child td {
        border-bottom: 0;
      }
      .doc-no {
        display: block;
        margin-top: 2px;
        font-size: var(--xnk-text-xs);
        color: var(--xnk-text-muted);
      }
      .chip {
        display: inline-block;
        padding: 2px 10px;
        border-radius: 999px;
        font-size: var(--xnk-text-sm);
        font-weight: 600;
        white-space: nowrap;
        background: color-mix(in srgb, currentColor 12%, transparent);
      }
      .verdict {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 var(--xnk-space-3);
        padding: 8px 12px;
        border-radius: 8px;
        font-weight: 600;
        background: color-mix(in srgb, currentColor 10%, transparent);
      }
      .verdict::before {
        content: '';
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: currentColor;
      }
      .issues {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: var(--xnk-space-3) 0 0;
        padding: 0;
        list-style: none;
      }
      .issues li {
        padding: 6px 10px;
        border-left: 3px solid currentColor;
        border-radius: 4px;
        background: color-mix(in srgb, currentColor 7%, transparent);
        font-size: var(--xnk-text-sm);
      }
      .issues li span {
        color: var(--xnk-text);
      }
      .empty-note {
        margin: 0;
        color: var(--xnk-text-muted);
      }
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-3) var(--xnk-space-4);
      }
      .card__title {
        margin: 0 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-2) var(--xnk-space-4);
        margin: 0;
      }
      dt {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      dd {
        margin: 0;
      }
      .field {
        font: inherit;
        font-size: var(--xnk-text-base);
        padding: 4px 8px;
        border: 1px solid var(--xnk-rule);
        border-radius: 6px;
        background: var(--xnk-paper);
        min-width: 0;
      }
      .bar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      .danger-btn {
        border: 1px solid var(--xnk-status-rejected-fg);
        background: var(--xnk-paper);
        color: var(--xnk-status-rejected-fg);
        border-radius: var(--xnk-radius-sm);
        padding: 6px 14px;
        font: inherit;
        cursor: pointer;
      }
      .doc-check--ok {
        color: var(--xnk-status-approved-fg);
      }
      .doc-check--blocked {
        color: var(--xnk-status-rejected-fg);
      }
      .doc-check--warn {
        color: var(--xnk-status-pending-fg);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      .actions-row {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        margin-top: var(--xnk-space-3);
        flex-wrap: wrap;
      }
      @media (max-width: 900px) {
        .layout {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    <ng-template #actions>
      @if (nextStatus(); as next) {
        @if (canManage()) {
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="busy()"
            (click)="advance(next)"
          >
            {{ advanceLabel(next) }}
          </button>
        }
      }
      @if (canManage() && cancellable()) {
        <button
          nz-button
          nzType="primary"
          nzDanger
          type="button"
          [disabled]="busy()"
          (click)="confirmCancel()"
          i18n
        >
          {{ i18n.t('Hủy lô hàng') }}
        </button>
      }
    </ng-template>

    @if (!inModal) {
      <xnk-topbar
        [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Lô hàng'), shipment()?.no ?? '…']"
        [status]="statusInfo()"
      >
        <div xnkActions class="bar">
          <ng-container *ngTemplateOutlet="actions" />
        </div>
      </xnk-topbar>
    } @else {
      <header class="modal-head">
        <div class="modal-head__no">{{ shipment()?.no ?? '…' }}</div>
        <div class="title-row">
          <h2 i18n>{{ i18n.t('Chi tiết lô hàng') }}</h2>
          @if (statusInfo(); as s) {
            <span class="pill" [ngClass]="'pill--' + s.tone">● {{ s.label }}</span>
          }
        </div>
        @if (shipment(); as s) {
          <div class="modal-sub">
            {{ partners.name(s.partnerId) }} · {{ s.carrier || '—' }} · {{ modeText(s.mode) }}
          </div>
        }
      </header>
    }

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được lô hàng. Thử lại sau.') }}
      </p>
    }
    @if (actionError(); as message) {
      <p class="error-text" role="alert" style="max-width: 1080px">{{ message }}</p>
    }

    @if (shipment(); as s) {
      <div class="kpis">
        <div class="kpi" [class.kpi--warn]="containerCount() === 0">
          <div class="kpi__label" i18n>{{ i18n.t('Container') }}</div>
          <div class="kpi__value xnk-num">{{ containerCount() }}</div>
          <div class="kpi__hint">
            {{ containerCount() === 0 ? i18n.t('Chưa khai báo') : i18n.t('Đã khai báo') }}
          </div>
        </div>
        <div class="kpi" [class.kpi--warn]="docCheck() !== null && !docCheck()?.ready">
          <div class="kpi__label" i18n>{{ i18n.t('Chứng từ') }}</div>
          <div class="kpi__value xnk-num">{{ docSummary() }}</div>
          <div class="kpi__hint">
            {{ docCheck()?.ready ? i18n.t('Đủ chứng từ để tiếp tục') : i18n.t('Chưa đủ chứng từ') }}
          </div>
        </div>
        <div class="kpi">
          <div class="kpi__label" i18n>{{ i18n.t('Dự kiến đến') }}</div>
          <div class="kpi__value xnk-num">{{ dateText(s.eta) }}</div>
        </div>
      </div>

      <div class="layout">
        <div class="col">
          <section class="card" aria-labelledby="info-title">
            <div class="card__head">
              <h2 class="card__title" id="info-title" i18n>{{ i18n.t('Thông tin vận chuyển') }}</h2>
              <span class="mode-chip">{{ modeText(s.mode) }}</span>
            </div>
            <dl class="kv-grid">
              <div class="kv">
                <dt i18n>{{ i18n.t('Đối tác') }}</dt>
                <dd>{{ partners.name(s.partnerId) }}</dd>
              </div>
              <div class="kv">
                <dt i18n>{{ i18n.t('Hãng vận chuyển') }}</dt>
                <dd>{{ s.carrier || '—' }}</dd>
              </div>
              <div class="kv">
                <dt i18n>{{ i18n.t('Số vận đơn đường biển') }}</dt>
                <dd class="mono">{{ s.blNo || '—' }}</dd>
              </div>
              <div class="kv">
                <dt i18n>{{ i18n.t('Số vận đơn hàng không') }}</dt>
                <dd class="mono">{{ s.awbNo || '—' }}</dd>
              </div>
              <span class="kv-sep" aria-hidden="true"></span>
              <div class="kv">
                <dt i18n>{{ i18n.t('Dự kiến đi') }}</dt>
                <dd class="xnk-num">{{ dateText(s.etd) }}</dd>
              </div>
              <div class="kv">
                <dt i18n>{{ i18n.t('Dự kiến đến') }}</dt>
                <dd class="xnk-num">{{ dateText(s.eta) }}</dd>
              </div>
              <div class="kv">
                <dt i18n>{{ i18n.t('Thực tế đi') }}</dt>
                <dd class="xnk-num">{{ dateText(s.atd) }}</dd>
              </div>
              <div class="kv">
                <dt i18n>{{ i18n.t('Thực tế đến') }}</dt>
                <dd class="xnk-num">{{ dateText(s.ata) }}</dd>
              </div>
            </dl>

            <h2 class="card__title" style="margin-top: var(--xnk-space-5, 20px)" i18n>Container</h2>
            <nz-table
              nzSize="small"
              [nzShowPagination]="false"
              [nzFrontPagination]="false"
              class="tbl"
            >
              <thead>
                <tr>
                  <th scope="col" i18n>{{ i18n.t('Số container') }}</th>
                  <th scope="col" i18n>{{ i18n.t('Loại') }}</th>
                  <th scope="col" i18n>{{ i18n.t('Số niêm phong') }}</th>
                </tr>
              </thead>
              <tbody>
                @if (!editing()) {
                  @for (c of s.containers ?? []; track c.containerNo) {
                    <tr>
                      <td>{{ c.containerNo }}</td>
                      <td>{{ c.type || '—' }}</td>
                      <td>{{ c.sealNo || '—' }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="3" class="state" i18n>{{ i18n.t('Chưa có container.') }}</td>
                    </tr>
                  }
                } @else {
                  @for (row of rows(); track $index) {
                    <tr>
                      <td>
                        <input
                          nz-input
                          class="field"
                          [attr.aria-label]="i18n.t('Số container')"
                          [(ngModel)]="row.containerNo"
                        />
                      </td>
                      <td>
                        <input
                          nz-input
                          class="field"
                          [attr.aria-label]="i18n.t('Loại container')"
                          [(ngModel)]="row.type"
                        />
                      </td>
                      <td>
                        <input
                          nz-input
                          class="field"
                          [attr.aria-label]="i18n.t('Số niêm phong')"
                          [(ngModel)]="row.sealNo"
                        />
                        <button
                          nz-button
                          nzType="link"
                          type="button"
                          style="background: none; border: 0; cursor: pointer"
                          (click)="removeRow($index)"
                          i18n
                        >
                          {{ i18n.t('Xóa') }}
                        </button>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </nz-table>

            @if (containerError(); as message) {
              <p class="error-text" role="alert">{{ message }}</p>
            }

            @if (canManage()) {
              <div class="actions-row">
                @if (!editing()) {
                  <button nz-button nzType="default" type="button" (click)="startEdit(s)" i18n>
                    {{ i18n.t('Sửa container') }}
                  </button>
                } @else {
                  <button nz-button nzType="default" type="button" (click)="addRow()" i18n>
                    {{ i18n.t('Thêm container') }}
                  </button>
                  <button
                    nz-button
                    nzType="default"
                    type="button"
                    (click)="editing.set(false)"
                    i18n
                  >
                    {{ i18n.t('Hủy') }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    [disabled]="busy()"
                    (click)="saveContainers()"
                    i18n
                  >
                    {{ i18n.t('Lưu container') }}
                  </button>
                }
              </div>
            }
          </section>

          <section class="card" aria-labelledby="timeline-title">
            <h2 class="card__title" id="timeline-title" i18n>{{ i18n.t('Dòng thời gian') }}</h2>
            @if (timeline().length) {
              <xnk-status-timeline [events]="timeline()" [current]="s.status" />
            } @else {
              <p class="empty-note" i18n>{{ i18n.t('Chưa có lịch sử trạng thái.') }}</p>
            }
          </section>
        </div>

        <div class="col">
          <section class="card" aria-labelledby="doccheck-title" data-testid="doc-check">
            <h2 class="card__title" id="doccheck-title" i18n>{{ i18n.t('Bộ chứng từ') }}</h2>
            @if (docCheck(); as check) {
              <p
                [class]="check.ready ? 'verdict doc-check--ok' : 'verdict doc-check--blocked'"
                role="status"
                data-testid="doc-check-verdict"
              >
                {{ check.ready ? i18n.t('Đủ chứng từ để tiếp tục') : i18n.t('Chưa đủ chứng từ') }}
              </p>
              <div class="tbl-scroll">
                <nz-table
                  nzSize="small"
                  [nzShowPagination]="false"
                  [nzFrontPagination]="false"
                  class="tbl"
                >
                  <thead>
                    <tr>
                      <th scope="col" i18n>{{ i18n.t('Chứng từ') }}</th>
                      <th scope="col" i18n>{{ i18n.t('Bắt buộc') }}</th>
                      <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (item of check.items; track item.type) {
                      <tr>
                        <td>{{ documentTypeLabel(item.type) }}</td>
                        <td>{{ item.required ? i18n.t('Có') : '—' }}</td>
                        <td>
                          <span
                            [class]="
                              item.state === 'APPROVED'
                                ? 'chip doc-check--ok'
                                : 'chip doc-check--blocked'
                            "
                            >{{ documentCheckStateLabel(item.state) }}</span
                          >
                          @if (item.documentNo) {
                            <span class="doc-no mono">{{ item.documentNo }}</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </div>
              @if (check.issues.length) {
                <ul class="issues">
                  @for (issue of check.issues; track issue.code + issue.type) {
                    <li
                      [class]="
                        issue.severity === 'BLOCKER' ? 'doc-check--blocked' : 'doc-check--warn'
                      "
                    >
                      <span
                        ><strong
                          >{{
                            issue.severity === 'BLOCKER' ? i18n.t('Chặn') : i18n.t('Cảnh báo')
                          }}:</strong
                        >
                        {{ i18n.t(issue.message) }}</span
                      >
                    </li>
                  }
                </ul>
              }
            } @else {
              <p class="state" i18n>{{ i18n.t('Không tải được bộ chứng từ.') }}</p>
            }
          </section>
        </div>
      </div>

      @if (s.mode === 'SEA') {
        <xnk-shipment-storage [shipment]="s" [etag]="etag()" (changed)="reload()" />
      }

      @if (inModal) {
        <footer class="modal-foot">
          <ng-container *ngTemplateOutlet="actions" />
        </footer>
      }
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }
  `,
})
export class ShipmentDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  protected readonly documentTypeLabel = documentTypeLabel;
  protected readonly documentCheckStateLabel = documentCheckStateLabel;
  /** Có từ route /shipments/:id (withComponentInputBinding). Trong popup để trống và lấy từ NZ_MODAL_DATA. */
  readonly id = input<string>();
  private readonly modalData = inject<ShipmentDetailModalData | null>(NZ_MODAL_DATA, {
    optional: true,
  });
  private readonly modalRef = inject<NzModalRef | null>(NzModalRef, { optional: true });
  /** Mở trong popup: ẩn topbar, hiện header và footer hành động. */
  readonly inModal = this.modalData !== null;
  readonly resolvedId = computed(() => this.id() ?? this.modalData?.id ?? '');

  private readonly api = inject(LOGISTICS_API);
  readonly partners = inject(PartnerDirectory);
  private readonly access = inject(AccessContextStore);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  readonly shipment = signal<ShipmentItem | null>(null);
  readonly etag = signal<string | null>(null);
  readonly history = signal<StatusHistoryItem[]>([]);
  readonly docCheck = signal<ShipmentDocumentCheckResult | null>(null);
  readonly loadError = signal(false);
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly editing = signal(false);
  readonly rows = signal<ContainerRow[]>([]);
  readonly containerError = signal<string | null>(null);

  readonly canManage = computed(
    () => this.access.user()?.permissions.includes('shipment:manage') ?? false,
  );

  readonly statusInfo = computed(() => {
    const s = this.shipment();
    return s ? { label: shipmentStatusLabel(s.status), tone: shipmentStatusTone(s.status) } : null;
  });

  readonly nextStatus = computed<ShipmentStatus | null>(() => {
    const s = this.shipment();
    return s ? nextShipmentStatus(s.status) : null;
  });

  readonly cancellable = computed(() => {
    const s = this.shipment();
    return s ? canCancelShipment(s.status) : false;
  });

  readonly containerCount = computed(() => this.shipment()?.containers?.length ?? 0);

  /** Số chứng từ đã duyệt / tổng số chứng từ trong bộ kiểm tra. */
  readonly docSummary = computed(() => {
    const check = this.docCheck();
    if (!check) {
      return '—';
    }
    const approved = check.items.filter((item) => item.state === 'APPROVED').length;
    return `${approved} / ${check.items.length}`;
  });

  readonly timeline = computed<StatusEvent[]>(() =>
    this.history().map((h) => ({
      status: h.toStatus,
      label: h.reason
        ? `${shipmentStatusLabel(h.toStatus as ShipmentStatus)} · ${h.reason}`
        : shipmentStatusLabel(h.toStatus as ShipmentStatus),
      at: h.at,
      actor: h.actorId.slice(0, 8),
    })),
  );

  ngOnInit(): void {
    this.partners.load();
    this.reload();
  }

  reload(): void {
    this.api.getShipment(this.resolvedId()).subscribe({
      next: ({ value, etag }) => {
        this.shipment.set(value);
        this.etag.set(etag ?? String(value.version ?? 1));
        this.loadError.set(false);
      },
      error: () => this.loadError.set(true),
    });
    this.api.checkShipmentDocuments(this.resolvedId()).subscribe({
      next: (result) => this.docCheck.set(result),
      error: () => this.docCheck.set(null),
    });
    this.api.getShipmentHistory(this.resolvedId()).subscribe({
      next: (rows) => this.history.set(rows),
      error: () => this.history.set([]),
    });
  }

  advanceLabel(next: ShipmentStatus): string {
    return `${xnkT('Chuyển sang:')} ${shipmentStatusLabel(next)}`;
  }

  advance(next: ShipmentStatus): void {
    this.runStatus(next, undefined);
  }

  confirmCancel(): void {
    this.modal.confirm({
      nzTitle: xnkT('Hủy lô hàng này?'),
      nzContent: xnkT('Chỉ hủy được trước khi hàng đi. Lô hàng đã hủy không chuyển tiếp được.'),
      nzOkText: xnkT('Hủy lô hàng'),
      nzOkDanger: true,
      nzCancelText: xnkT('Đóng'),
      nzOnOk: () => this.runStatus('CANCELLED', undefined),
    });
  }

  startEdit(s: ShipmentItem): void {
    this.rows.set(
      (s.containers ?? []).map((c) => ({
        containerNo: c.containerNo,
        type: c.type ?? '',
        sealNo: c.sealNo ?? '',
      })),
    );
    this.containerError.set(null);
    this.editing.set(true);
  }

  addRow(): void {
    this.rows.update((r) => [...r, { containerNo: '', type: '', sealNo: '' }]);
  }

  removeRow(index: number): void {
    this.rows.update((r) => r.filter((_, i) => i !== index));
  }

  saveContainers(): void {
    const containers: ContainerItem[] = this.rows()
      .filter((r) => r.containerNo.trim() !== '')
      .map((r) => ({
        containerNo: r.containerNo.trim(),
        type: r.type.trim() || undefined,
        sealNo: r.sealNo.trim() || undefined,
      }));
    const dups = duplicateContainerNos(containers);
    if (dups.length > 0) {
      this.containerError.set(`${xnkT('Số container bị trùng:')} ${dups.join(', ')}`);
      return;
    }
    const losing = containersLosingMilestones(this.shipment()?.containers ?? [], containers);
    if (losing.length > 0) {
      this.modal.confirm({
        nzTitle: xnkT('Xóa container đã có mốc?'),
        nzContent: xnkT(
          'Ngày lấy khỏi cảng và ngày trả vỏ được giữ theo số container. Xóa hoặc đổi số thì các ngày đã ghi sẽ mất.',
        ),
        nzOkText: xnkT('Lưu container'),
        nzOkDanger: true,
        nzCancelText: xnkT('Hủy'),
        nzOnOk: () => this.sendContainers(containers),
      });
      return;
    }
    this.sendContainers(containers);
  }

  private sendContainers(containers: ContainerItem[]): void {
    this.busy.set(true);
    this.containerError.set(null);
    this.api.setShipmentContainers(this.resolvedId(), containers).subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(false);
        this.message.success(xnkT('Đã lưu container.'));
        this.reload();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.containerError.set(logisticsErrorMessage(err));
      },
    });
  }

  modeText(mode: ShipmentItem['mode']): string {
    return shipmentModeLabel(mode);
  }

  dateText(value: string | null | undefined): string {
    return instantDateText(value);
  }

  private runStatus(to: ShipmentStatus, note: string | undefined): void {
    const etag = this.etag();
    if (!etag) {
      return;
    }
    this.busy.set(true);
    this.actionError.set(null);
    this.api.changeShipmentStatus(this.resolvedId(), etag, to, note).subscribe({
      next: () => {
        this.busy.set(false);
        this.message.success(xnkT('Đã cập nhật trạng thái lô hàng.'));
        this.reload();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.actionError.set(logisticsErrorMessage(err));
      },
    });
  }
}
