import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { DatePipe, NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { showStatusNotice } from '../../shared/status-notice';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  AccessContextStore,
  TopbarComponent,
  XnkI18n,
  XnkMoneyInputDirective,
  serverValidationDetail,
} from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { AI_APPROVAL_API } from './ai-approval.api';
import {
  DECISION_OUTCOMES,
  EMPTY_BAND_DRAFT,
  bandDraftError,
  canRevoke,
  checkLabel,
  configDraftError,
  configToDraft,
  failedChecks,
  outcomeLabel,
  outcomeTone,
  shortId,
  statusLine,
  toConfigWrite,
} from './ai-approval.logic';
import type {
  BandDraft,
  BranchConfig,
  ConfigDraft,
  Decision,
  DecisionOutcome,
  Overview,
  PriceBand,
} from './ai-approval.logic';

const PAGE_SIZE = 50;

const STYLES = `
  .status { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 10px; border: 1px solid var(--xnk-rule); margin: 0 0 var(--xnk-space-4); }
  .status--ok { background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); border-color: transparent; }
  .status--error { background: var(--xnk-status-rejected-bg); color: var(--xnk-status-rejected-fg); border-color: transparent; }
  .status-dot { width: 10px; height: 10px; border-radius: 50%; background: currentColor; flex: none; }
  .status-text { font-weight: 600; font-size: var(--xnk-text-md, 15px); }
  .notice { margin: 0 0 var(--xnk-space-3); padding: 10px 14px; border-radius: 8px; border: 1px solid var(--xnk-rule); }
  .notice--ok { background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); }
  .notice--error { background: var(--xnk-status-rejected-bg); color: var(--xnk-status-rejected-fg); }
  .flow { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; align-items: stretch; margin: 0 0 20px; }
  .flow-step { display: flex; gap: 10px; align-items: flex-start; padding: 12px; border: 1px solid var(--xnk-rule); border-radius: 10px; background: var(--xnk-surface, #fff); }
  .flow-step strong { display: block; font-size: var(--xnk-text-sm); }
  .flow-step span.desc { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .flow-num { width: 24px; height: 24px; border-radius: 50%; background: var(--xnk-rule); display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; flex: none; }
  .flow-step--ok .flow-num { background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); }
  .flow-step--warn .flow-num { background: var(--xnk-status-rejected-bg); color: var(--xnk-status-rejected-fg); }
  .section { margin: 28px 0 12px; }
  .section-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
  .section-title { margin: 0; font-size: var(--xnk-text-lg); font-weight: 600; }
  .hint { margin: 0 0 var(--xnk-space-3); color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .muted { color: var(--xnk-text-muted); }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: var(--xnk-text-sm); }
  .field-error { color: var(--xnk-status-rejected-fg); font-size: var(--xnk-text-sm); margin: 6px 0 0; }
  .card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }
  .bar { height: 6px; border-radius: 3px; background: var(--xnk-rule); overflow: hidden; }
  .bar > span { display: block; height: 100%; background: var(--xnk-status-approved-fg); }
  .card { border: 1px solid var(--xnk-rule); border-radius: 10px; padding: 12px; background: var(--xnk-surface, #fff); display: flex; flex-direction: column; gap: 8px; }
  .card--off { opacity: 0.85; }
  .card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .card-title { font-weight: 600; }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .field { display: grid; gap: 4px; font-size: var(--xnk-text-sm); }
  .field small { color: var(--xnk-text-muted); }
  .field-input { width: 100%; }
  .card-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .usage { font-size: var(--xnk-text-sm); }
  .toolbar { display: flex; flex-wrap: wrap; gap: var(--xnk-space-3); align-items: flex-end; margin-bottom: var(--xnk-space-3); }
  .toolbar .field { min-width: 200px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 8px; margin: 0 0 24px; }
  .kpi { border: 1px solid var(--xnk-rule); border-radius: 10px; padding: 10px 12px; display: grid; gap: 2px; }
  .kpi strong { font-size: 20px; font-weight: 600; }
  .kpi span { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .dtable { border: 1px solid var(--xnk-rule); border-radius: 10px; overflow: hidden; }
  .drow { display: grid; grid-template-columns: 110px 150px 130px minmax(260px, 1fr) auto; gap: 12px; align-items: start; padding: 8px 12px; border-top: 1px solid var(--xnk-rule); border-left: 3px solid var(--xnk-status-approved-fg); font-size: var(--xnk-text-sm); }
  .drow--head { border-top: 0; border-left: 0; background: var(--xnk-rule-soft, #f7f7f7); color: var(--xnk-text-muted); font-weight: 600; padding: 6px 12px; }
  .drow--manual { border-left-color: var(--xnk-status-rejected-fg); }
  .drow > span { min-width: 0; }
  .cell-time, .cell-order { display: grid; gap: 2px; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .chip { padding: 1px 6px; border-radius: 4px; font-size: 12px; background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); white-space: nowrap; }
  .chip--bad { background: var(--xnk-status-rejected-bg); color: var(--xnk-status-rejected-fg); }
  .reason { display: block; margin-top: 4px; color: var(--xnk-status-rejected-fg); }
  .reason span { display: block; }
  .reason.muted { color: var(--xnk-text-muted); }
  @media (max-width: 900px) {
    .drow { grid-template-columns: 1fr 1fr; }
    .drow--head { display: none; }
  }
  .empty { padding: 20px; text-align: center; color: var(--xnk-text-muted); border: 1px dashed var(--xnk-rule); border-radius: 10px; }
  .editor { margin: var(--xnk-space-3) 0; padding: 16px; border: 1px solid var(--xnk-rule); border-radius: 12px; display: grid; gap: 10px; }
  .editor-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .band-form { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
  .band-form .field { min-width: 160px; }
  .band-form .field--wide { min-width: 260px; flex: 1; }
  .band-card-foot { display: flex; gap: 8px; justify-content: flex-end; }
  .more { margin-top: var(--xnk-space-2); }
`;

/**
 * Màn hình quản lý AI tự duyệt đơn: AI đã làm gì và vì sao, bật/tắt theo chi nhánh, khung giá, hủy duyệt.
 * Xem cần ai_approval:read, sửa và hủy duyệt cần ai_approval:manage. Ẩn nút ở đây chỉ là lớp giao diện; backend
 * kiểm quyền và phạm vi chi nhánh. Không có nút nào khiến AI duyệt một đơn.
 */
@Component({
  selector: 'xnk-ai-approval-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgbTooltip,
    DatePipe,
    NgClass,
    FormsModule,
    XnkMoneyInputDirective,
    TopbarComponent,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
  ],
  styles: [LIST_PAGE_STYLES, STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[t('Quản trị'), t('AI tự duyệt đơn')]" />

    <h1 class="page-title">{{ t('AI tự duyệt đơn') }}</h1>
    <p class="sub">
      {{
        t(
          'Xem AI đã duyệt hoặc chuyển người duyệt đơn nào, và vì sao. Bật theo chi nhánh, đặt khung giá, hủy duyệt khi cần.'
        )
      }}
    </p>

    @if (loadError()) {
      <p class="notice notice--error" role="alert">
        {{ t('Không tải được dữ liệu AI tự duyệt. Thử lại sau.') }}
      </p>
    }
    @if (overview()) {
      <section class="status" [ngClass]="'status--' + status().tone" role="status">
        <span class="status-dot" aria-hidden="true"></span>
        <span class="status-text">{{ t(status().text) }}</span>
      </section>
    }

    <section class="flow" [attr.aria-label]="t('Cách AI quyết định')">
      <div class="flow-step">
        <span class="flow-num" aria-hidden="true">1</span>
        <div>
          <strong>{{ t('Đơn được nộp') }}</strong>
          <span class="desc">{{ t('Đơn đang ở trạng thái chờ duyệt') }}</span>
        </div>
      </div>
      <div class="flow-step">
        <span class="flow-num" aria-hidden="true">2</span>
        <div>
          <strong>{{ t('AI kiểm tra đủ điều kiện') }}</strong>
          <span class="desc">{{
            t('Chi nhánh, hợp đồng, khung giá, trần tiền, trần số đơn')
          }}</span>
        </div>
      </div>
      <div class="flow-step flow-step--ok">
        <span class="flow-num" aria-hidden="true">✓</span>
        <div>
          <strong>{{ t('Đủ mọi điều kiện: AI duyệt') }}</strong>
          <span class="desc">{{ t('Đơn được duyệt và ghi nhật ký') }}</span>
        </div>
      </div>
      <div class="flow-step flow-step--warn">
        <span class="flow-num" aria-hidden="true">!</span>
        <div>
          <strong>{{ t('Thiếu một điều kiện: người duyệt') }}</strong>
          <span class="desc">{{ t('Đơn đi đường duyệt tay, kèm lý do') }}</span>
        </div>
      </div>
    </section>

    <div class="kpis" role="list" [attr.aria-label]="t('Tóm tắt hôm nay')">
      @for (k of kpis(); track k.label) {
        <div class="kpi" role="listitem">
          <strong>{{ k.value }}</strong>
          <span>{{ t(k.label) }}</span>
        </div>
      }
    </div>

    <section class="section" [attr.aria-labelledby]="'ai-branches-title'">
      <div class="section-head">
        <h2 class="section-title" id="ai-branches-title">{{ t('1. Bật theo chi nhánh') }}</h2>
      </div>
      <p class="hint">
        {{ t('Tắt công tắc của chi nhánh thì AI không duyệt đơn nào của chi nhánh đó.') }}
        {{ t('Chưa đặt trần tiền một đơn thì AI cũng không duyệt đơn nào của chi nhánh.') }}
      </p>
      <div class="card-grid">
        @for (b of branches(); track b.branchId) {
          <article class="card" [class.card--off]="!draftOf(b).enabled">
            <div class="card-head">
              <span class="card-title">
                {{ t('Chi nhánh') }}
                <span class="mono" [ngbTooltip]="b.branchId">{{ shortId(b.branchId) }}</span>
              </span>
              <nz-switch
                [ngModel]="draftOf(b).enabled"
                [nzDisabled]="!canManage()"
                [nzCheckedChildren]="t('Bật')"
                [nzUnCheckedChildren]="t('Tắt')"
                [attr.aria-label]="t('Bật AI tự duyệt cho chi nhánh')"
                (ngModelChange)="patchDraft(b, { enabled: $event })"
              />
            </div>
            <div class="fields">
              <label class="field">
                <span>{{ t('Trần tiền một đơn') }}</span>
                <input
                  nz-input
                  class="field-input"
                  xnkMoney
                  [disabled]="!canManage()"
                  [ngModel]="draftOf(b).maxOrderAmount"
                  (ngModelChange)="patchDraft(b, { maxOrderAmount: $event })"
                />
                <small>{{ t('Đơn có tổng tiền vượt mức này đi đường duyệt tay.') }}</small>
              </label>
              <label class="field">
                <span>{{ t('Trần số đơn mỗi ngày') }}</span>
                <input
                  nz-input
                  class="field-input"
                  inputmode="numeric"
                  [disabled]="!canManage()"
                  [ngModel]="draftOf(b).dailyCap"
                  (ngModelChange)="patchDraft(b, { dailyCap: $event })"
                />
                <small>{{ t('Hết trần trong ngày thì các đơn sau đi đường duyệt tay.') }}</small>
              </label>
            </div>
            <div class="bar" aria-hidden="true">
              <span [style.width.%]="usagePct(b)"></span>
            </div>
            <div class="card-foot">
              <span class="usage">
                {{ t('Hôm nay đã duyệt') }} <strong>{{ b.approvedToday }}</strong> /
                {{ draftOf(b).dailyCap }}
                @if (b.updatedAt) {
                  · {{ t('cập nhật') }} {{ b.updatedAt | date: 'dd/MM/yyyy HH:mm' }}
                }
              </span>
              @if (canManage()) {
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  [disabled]="savingBranch() === b.branchId || !!draftError(b)"
                  (click)="saveConfig(b)"
                >
                  {{ savingBranch() === b.branchId ? t('Đang lưu…') : t('Lưu') }}
                </button>
              }
            </div>
            @if (draftError(b); as err) {
              <p class="field-error" role="alert">{{ t(err) }}</p>
            }
          </article>
        } @empty {
          <p class="empty">{{ t('Chưa có chi nhánh nào trong phạm vi của bạn.') }}</p>
        }
      </div>
    </section>

    <section class="section" [attr.aria-labelledby]="'ai-decisions-title'">
      <div class="section-head">
        <h2 class="section-title" id="ai-decisions-title">{{ t('2. Quyết định của AI') }}</h2>
      </div>
      <p class="hint">
        {{ t('Mỗi đơn được ghi một dòng: AI duyệt, hoặc chuyển người duyệt và lý do.') }}
      </p>
      <div class="toolbar" role="search" [attr.aria-label]="t('Lọc quyết định')">
        <div class="field">
          <span id="ai-outcome-label">{{ t('Kết quả') }}</span>
          <nz-select
            aria-labelledby="ai-outcome-label"
            [ngModel]="outcomeFilter() ?? ''"
            (ngModelChange)="setOutcome($event)"
          >
            <nz-option [nzValue]="''" [nzLabel]="t('Tất cả')" />
            @for (o of outcomes; track o) {
              <nz-option [nzValue]="o" [nzLabel]="t(outcomeLabel(o))" />
            }
          </nz-select>
        </div>
        <button nz-button type="button" (click)="reloadDecisions()">{{ t('Tải lại') }}</button>
      </div>

      @if (revoking(); as r) {
        <section class="editor" [attr.aria-label]="t('Hủy duyệt đơn')">
          <strong>{{ t('Hủy duyệt đơn') }} {{ r.orderNo }}</strong>
          <p class="hint">
            {{ t('Đơn sẽ chuyển sang Đã hủy và được ghi vào nhật ký.') }}
          </p>
          <label class="field" for="ai-revoke-reason">
            <span>{{ t('Lý do (bắt buộc)') }}</span>
            <textarea
              nz-input
              id="ai-revoke-reason"
              rows="2"
              maxlength="500"
              [ngModel]="revokeReason()"
              (ngModelChange)="revokeReason.set($event)"
            ></textarea>
          </label>
          <div class="editor-actions">
            <button
              nz-button
              nzType="primary"
              nzDanger
              type="button"
              [disabled]="revokeBusy() || !revokeReason().trim()"
              (click)="confirmRevoke(r)"
            >
              {{ revokeBusy() ? t('Đang hủy…') : t('Hủy duyệt') }}
            </button>
            <button nz-button type="button" [disabled]="revokeBusy()" (click)="revoking.set(null)">
              {{ t('Đóng') }}
            </button>
          </div>
        </section>
      }

      <div class="dtable" role="table" [attr.aria-label]="t('Quyết định của AI')">
        <div class="drow drow--head" role="row">
          <span role="columnheader">{{ t('Thời điểm') }}</span>
          <span role="columnheader">{{ t('Đơn') }}</span>
          <span role="columnheader">{{ t('Kết quả') }}</span>
          <span role="columnheader">{{ t('Điều kiện') }}</span>
          <span role="columnheader"></span>
        </div>
        @for (d of decisions(); track d.id) {
          <div class="drow" role="row" [class.drow--manual]="d.outcome !== 'APPROVED'">
            <span class="cell-time" role="cell">
              {{ d.decidedAt | date: 'dd/MM HH:mm:ss' }}
            </span>
            <span class="cell-order" role="cell">
              <span class="mono">{{ d.orderNo }}</span>
              <span class="muted mono" [ngbTooltip]="d.branchId">{{ shortId(d.branchId) }}</span>
            </span>
            <span class="cell-outcome" role="cell">
              <span class="xnk-status" [ngClass]="'xnk-status--' + outcomeTone(d.outcome)">{{
                t(outcomeLabel(d.outcome))
              }}</span>
            </span>
            <span class="cell-checks" role="cell">
              <span class="chips">
                @for (c of d.checks; track c.code) {
                  <span
                    class="chip"
                    [class.chip--bad]="!c.ok"
                    [ngbTooltip]="t(checkLabel(c.code)) + (c.detail ? ': ' + c.detail : '')"
                    >{{ c.ok ? '✓' : '✗' }} {{ t(checkLabel(c.code)) }}</span
                  >
                }
              </span>
              @if (failedChecks(d).length) {
                <span class="reason">
                  @for (c of failedChecks(d); track c.code) {
                    <span>{{ c.detail }}</span>
                  }
                </span>
              } @else {
                <span class="reason muted">{{ d.summary }}</span>
              }
            </span>
            <span class="cell-action" role="cell">
              @if (canRevoke(d, decisions(), canManage())) {
                <button nz-button nzDanger nzSize="small" type="button" (click)="startRevoke(d)">
                  {{ t('Hủy duyệt') }}
                </button>
              }
            </span>
          </div>
        } @empty {
          @if (!decisionsLoading()) {
            <p class="empty">{{ t('AI chưa có quyết định nào.') }}</p>
          }
        }
      </div>
      @if (decisionsCursor()) {
        <button
          class="more"
          nz-button
          type="button"
          [disabled]="decisionsLoading()"
          (click)="loadMoreDecisions()"
        >
          {{ t('Xem thêm') }}
        </button>
      }
    </section>

    <section class="section" [attr.aria-labelledby]="'ai-bands-title'">
      <div class="section-head">
        <h2 class="section-title" id="ai-bands-title">{{ t('3. Khung giá sản phẩm') }}</h2>
      </div>
      <p class="hint">
        {{
          t(
            'Sản phẩm chưa có khung giá thì AI không duyệt đơn có sản phẩm đó. Đơn giá phải nằm trong khung, kể cả hai đầu.'
          )
        }}
      </p>
      <div class="card-grid">
        @for (b of bands(); track b.productId + b.currency) {
          <article class="card">
            <div class="card-head">
              <span class="card-title" [ngbTooltip]="b.productId">{{
                productLabel(b.productId)
              }}</span>
              <span class="xnk-status xnk-status--approved">{{ b.currency }}</span>
            </div>
            <div class="fields">
              <div class="field">
                <span>{{ t('Giá tối thiểu') }}</span>
                <span class="mono">{{ b.minPrice }}</span>
              </div>
              <div class="field">
                <span>{{ t('Giá tối đa') }}</span>
                <span class="mono">{{ b.maxPrice }}</span>
              </div>
            </div>
            @if (canManage()) {
              <div class="band-card-foot">
                <button nz-button type="button" (click)="editBand(b)">{{ t('Sửa') }}</button>
                <button nz-button nzDanger type="button" (click)="confirmDeleteBand(b)">
                  {{ t('Xóa') }}
                </button>
              </div>
            }
          </article>
        } @empty {
          <p class="empty">
            {{ t('Chưa có khung giá nào. AI sẽ không duyệt đơn nào cho tới khi có.') }}
          </p>
        }
      </div>
      @if (bandsCursor()) {
        <button class="more" nz-button type="button" (click)="loadMoreBands()">
          {{ t('Xem thêm') }}
        </button>
      }

      @if (canManage()) {
        <div class="editor" role="group" [attr.aria-label]="t('Thêm hoặc sửa khung giá')">
          <strong>{{ t('Thêm hoặc sửa khung giá') }}</strong>
          <div class="band-form">
            <div class="field field--wide">
              <span id="ai-band-product-label">{{ t('Sản phẩm') }}</span>
              <nz-select
                nzShowSearch
                aria-labelledby="ai-band-product-label"
                [nzPlaceHolder]="t('Chọn sản phẩm')"
                [nzOptions]="productOptions()"
                [ngModel]="bandDraft().productId"
                (ngModelChange)="patchBand({ productId: $event })"
              />
            </div>
            <label class="field">
              <span>{{ t('Đồng tiền') }}</span>
              <input
                nz-input
                maxlength="3"
                [ngModel]="bandDraft().currency"
                (ngModelChange)="patchBand({ currency: ($event || '').toUpperCase() })"
              />
            </label>
            <label class="field">
              <span>{{ t('Giá tối thiểu') }}</span>
              <input
                nz-input
                xnkMoney
                [ngModel]="bandDraft().minPrice"
                (ngModelChange)="patchBand({ minPrice: $event })"
              />
            </label>
            <label class="field">
              <span>{{ t('Giá tối đa') }}</span>
              <input
                nz-input
                xnkMoney
                [ngModel]="bandDraft().maxPrice"
                (ngModelChange)="patchBand({ maxPrice: $event })"
              />
            </label>
            <button
              nz-button
              nzType="primary"
              type="button"
              [disabled]="bandBusy() || !!bandError()"
              (click)="saveBand()"
            >
              {{ bandBusy() ? t('Đang lưu…') : t('Lưu khung giá') }}
            </button>
          </div>
          @if (bandError(); as err) {
            @if (bandTouched()) {
              <p class="field-error" role="alert">{{ t(err) }}</p>
            }
          }
        </div>
      }
    </section>
  `,
})
export class AiApprovalPageComponent implements OnInit {
  private readonly api = inject(AI_APPROVAL_API);
  private readonly access = inject(AccessContextStore);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(XnkI18n);

  private readonly master = inject(MASTER_DATA_API);

  readonly outcomes = DECISION_OUTCOMES;
  readonly outcomeLabel = outcomeLabel;
  readonly outcomeTone = outcomeTone;
  readonly checkLabel = checkLabel;
  readonly failedChecks = failedChecks;
  readonly canRevoke = canRevoke;
  readonly shortId = shortId;

  readonly overview = signal<Overview | null>(null);
  readonly branches = computed(() => this.overview()?.branches ?? []);
  readonly status = computed(() => {
    const ov = this.overview();
    return ov ? statusLine(ov) : { tone: 'ok' as const, text: '' };
  });
  readonly drafts = signal<Record<string, ConfigDraft>>({});
  readonly savingBranch = signal<string | null>(null);

  readonly decisions = signal<Decision[]>([]);
  readonly decisionsCursor = signal<string | null>(null);
  readonly decisionsLoading = signal(false);
  readonly outcomeFilter = signal<DecisionOutcome | null>(null);

  readonly bands = signal<PriceBand[]>([]);
  readonly bandsCursor = signal<string | null>(null);
  readonly bandDraft = signal<BandDraft>({ ...EMPTY_BAND_DRAFT });
  readonly bandBusy = signal(false);
  readonly bandTouched = signal(false);
  readonly bandError = computed(() => bandDraftError(this.bandDraft()));

  readonly revoking = signal<Decision | null>(null);
  readonly revokeReason = signal('');
  readonly revokeBusy = signal(false);

  readonly loadError = signal(false);
  readonly notice = signal<{ tone: 'ok' | 'error'; text: string } | null>(null);
  private readonly noticeToast = showStatusNotice(this.notice, (n) => ({
    type: n.tone === 'ok' ? 'success' : 'error',
    text: n.text,
  }));

  /** Quyền sửa chỉ để hiện hay ẩn nút; backend vẫn trả 403 khi thiếu ai_approval:manage. */
  readonly canManage = computed(() => this.access.hasPermission('ai_approval:manage'));

  ngOnInit(): void {
    this.reloadOverview();
    this.reloadDecisions();
    this.reloadBands();
    this.loadProducts();
  }

  t(text: string): string {
    return this.i18n.t(text);
  }

  // ---- sản phẩm (để chọn thay vì gõ mã)

  readonly productOptions = signal<{ label: string; value: string }[]>([]);
  private readonly productNames = computed(
    () => new Map(this.productOptions().map((o) => [o.value, o.label])),
  );

  /** Tên sản phẩm cho khung giá; mã lạ (không có trong danh sách) thì hiện mã rút gọn. */
  productLabel(productId: string): string {
    return this.productNames().get(productId) ?? shortId(productId);
  }

  private loadProducts(): void {
    this.master
      .listProducts({ limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) =>
          this.productOptions.set(
            page.items.flatMap((p) =>
              p.id ? [{ label: `${p.sku} · ${p.name}`, value: p.id }] : [],
            ),
          ),
        error: () => this.productOptions.set([]),
      });
  }

  // ---- tóm tắt

  /** Số liệu đầu trang: tổng hợp từ cấu hình chi nhánh và các quyết định đã tải. */
  readonly kpis = computed(() => {
    const brs = this.branches();
    const approvedToday = brs.reduce((sum, b) => sum + b.approvedToday, 0);
    const manual = this.decisions().filter((d) => d.outcome !== 'APPROVED').length;
    return [
      { label: 'Đã AI duyệt hôm nay', value: approvedToday },
      {
        label: 'Chi nhánh đang bật',
        value: `${brs.filter((b) => b.enabled).length} / ${brs.length}`,
      },
      { label: 'Chuyển người duyệt (đã tải)', value: manual },
      { label: 'Khung giá sản phẩm', value: this.bands().length },
    ];
  });

  usagePct(b: BranchConfig): number {
    return b.dailyCap > 0 ? Math.min(100, (b.approvedToday / b.dailyCap) * 100) : 0;
  }

  // ---- cấu hình chi nhánh

  draftOf(b: BranchConfig): ConfigDraft {
    return this.drafts()[b.branchId] ?? configToDraft(b);
  }

  patchDraft(b: BranchConfig, change: Partial<ConfigDraft>): void {
    this.drafts.update((d) => ({ ...d, [b.branchId]: { ...this.draftOf(b), ...change } }));
  }

  draftError(b: BranchConfig): string | null {
    return configDraftError(this.draftOf(b));
  }

  saveConfig(b: BranchConfig): void {
    if (this.draftError(b)) {
      return;
    }
    this.savingBranch.set(b.branchId);
    this.api
      .updateConfig(b.branchId, toConfigWrite(this.draftOf(b)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingBranch.set(null);
          this.drafts.update((d) => {
            const { [b.branchId]: _removed, ...rest } = d;
            return rest;
          });
          this.notice.set({ tone: 'ok', text: this.t('Đã lưu cấu hình chi nhánh.') });
          this.reloadOverview();
        },
        error: (err: unknown) => {
          this.savingBranch.set(null);
          this.notice.set({
            tone: 'error',
            text: serverValidationDetail(err) ?? this.t('Không lưu được cấu hình. Thử lại sau.'),
          });
        },
      });
  }

  private reloadOverview(): void {
    this.api
      .overview()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (ov) => {
          this.overview.set(ov);
          this.loadError.set(false);
        },
        error: () => this.loadError.set(true),
      });
  }

  // ---- quyết định

  setOutcome(value: string): void {
    this.outcomeFilter.set(value === '' ? null : (value as DecisionOutcome));
    this.reloadDecisions();
  }

  reloadDecisions(): void {
    this.decisions.set([]);
    this.decisionsCursor.set(null);
    this.fetchDecisions(null);
  }

  loadMoreDecisions(): void {
    this.fetchDecisions(this.decisionsCursor());
  }

  private fetchDecisions(cursor: string | null): void {
    this.decisionsLoading.set(true);
    this.api
      .decisions(this.outcomeFilter(), cursor, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.decisions.update((cur) => [...cur, ...page.items]);
          this.decisionsCursor.set(page.nextCursor);
          this.decisionsLoading.set(false);
        },
        error: () => {
          this.decisionsLoading.set(false);
          this.loadError.set(true);
        },
      });
  }

  startRevoke(d: Decision): void {
    this.revoking.set(d);
    this.revokeReason.set('');
  }

  confirmRevoke(d: Decision): void {
    const reason = this.revokeReason().trim();
    if (!reason) {
      return;
    }
    this.modal.confirm({
      nzTitle: this.t('Hủy duyệt đơn {no}?').replace('{no}', d.orderNo),
      nzContent: this.t('Đơn sẽ bị hủy và không hoàn tác được từ màn hình này.'),
      nzOkText: this.t('Hủy duyệt'),
      nzCancelText: this.t('Đóng'),
      nzOnOk: () => this.revoke(d, reason),
    });
  }

  private revoke(d: Decision, reason: string): void {
    this.revokeBusy.set(true);
    this.api
      .revoke(d.orderId, reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.revokeBusy.set(false);
          this.revoking.set(null);
          this.notice.set({ tone: 'ok', text: this.t('Đã hủy duyệt đơn.') });
          this.reloadDecisions();
          this.reloadOverview();
        },
        error: (err: unknown) => {
          this.revokeBusy.set(false);
          this.notice.set({
            tone: 'error',
            text:
              serverValidationDetail(err) ??
              this.t('Không hủy duyệt được. Đơn có thể đã đổi hoặc đã được xử lý.'),
          });
        },
      });
  }

  // ---- khung giá

  private reloadBands(): void {
    this.bands.set([]);
    this.fetchBands(null);
  }

  loadMoreBands(): void {
    this.fetchBands(this.bandsCursor());
  }

  private fetchBands(cursor: string | null): void {
    this.api
      .priceBands(cursor, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.bands.update((cur) => [...cur, ...page.items]);
          this.bandsCursor.set(page.nextCursor);
        },
        error: () => this.loadError.set(true),
      });
  }

  patchBand(change: Partial<BandDraft>): void {
    this.bandTouched.set(true);
    this.bandDraft.update((d) => ({ ...d, ...change }));
  }

  editBand(b: PriceBand): void {
    this.bandTouched.set(false);
    this.bandDraft.set({
      productId: b.productId,
      currency: b.currency,
      minPrice: b.minPrice,
      maxPrice: b.maxPrice,
    });
  }

  saveBand(): void {
    if (this.bandError()) {
      this.bandTouched.set(true);
      return;
    }
    this.bandBusy.set(true);
    this.api
      .upsertBand(this.bandDraft())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.bandBusy.set(false);
          this.bandDraft.set({ ...EMPTY_BAND_DRAFT });
          this.bandTouched.set(false);
          this.notice.set({ tone: 'ok', text: this.t('Đã lưu khung giá.') });
          this.reloadBands();
        },
        error: (err: unknown) => {
          this.bandBusy.set(false);
          this.notice.set({
            tone: 'error',
            text: serverValidationDetail(err) ?? this.t('Không lưu được khung giá. Thử lại sau.'),
          });
        },
      });
  }

  confirmDeleteBand(b: PriceBand): void {
    this.modal.confirm({
      nzTitle: this.t('Xóa khung giá của sản phẩm {id} ({cur})?')
        .replace('{id}', shortId(b.productId))
        .replace('{cur}', b.currency),
      nzContent: this.t('Sau khi xóa, AI sẽ không duyệt đơn có sản phẩm này.'),
      nzOkText: this.t('Xóa'),
      nzCancelText: this.t('Đóng'),
      nzOnOk: () => {
        this.api
          .deleteBand(b.productId, b.currency)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.notice.set({ tone: 'ok', text: this.t('Đã xóa khung giá.') });
              this.reloadBands();
            },
            error: () =>
              this.notice.set({
                tone: 'error',
                text: this.t('Không xóa được khung giá. Thử lại sau.'),
              }),
          });
      },
    });
  }
}
