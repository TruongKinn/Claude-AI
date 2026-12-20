import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTooltipDirective } from 'ng-zorro-antd/tooltip';
import { TopbarComponent, XnkIconComponent, XnkI18n } from 'shared-ui';
import { ApiBuilderComponent } from './api-builder.component';
import { showSecret } from './secret-dialog';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { COMMON_API_ADMIN_API, HttpCommonApiAdminApi } from './common-api.api';
import type { CommonApiAdminApi } from './common-api.api';
import type {
  CommonApiClient,
  CommonApiEndpoint,
  CommonApiLog,
  CommonApiSummary,
  CreatedCommonApiClient,
} from './common-api.logic';
import {
  OUTCOME_OPTIONS,
  callLabel,
  commonApiErrorDetail,
  isValidClientCode,
  isValidRateLimit,
  outcomeLabel,
  outcomeTone,
  purgeConfirmText,
  rotateConfirmText,
} from './common-api.logic';

const COMMON_API_STYLES = `
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: var(--xnk-text-sm); }
  .muted { color: var(--xnk-text-muted); }
  .head { margin-bottom: var(--xnk-space-4); max-width: 78ch; }
  .alert-gap { margin-bottom: var(--xnk-space-4); }
  .count { display: inline-block; min-width: 20px; margin-left: 6px; padding: 0 6px; border-radius: 10px; background: var(--xnk-selected); color: var(--xnk-text-muted); font-size: 12px; line-height: 20px; text-align: center; }
  .panel { background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: var(--xnk-radius); overflow: hidden; margin-bottom: var(--xnk-space-4); }
  .panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px 16px; border-bottom: 1px solid var(--xnk-rule); }
  .panel-title { font-weight: 600; }
  .panel-note { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); margin: 2px 0 0; }
  .form-row { display: grid; grid-template-columns: minmax(180px, 240px) minmax(200px, 1fr) auto; gap: 8px; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--xnk-rule); background: var(--xnk-mist); }
  .filters { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--xnk-rule); background: var(--xnk-mist); }
  .filters > nz-select { width: 200px; }
  .filters > input { width: 220px; }
  .filters .spacer { flex: 1; min-width: 0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .time { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .time small { display: block; color: var(--xnk-text-muted); font-size: 12px; }
  .http { display: inline-block; min-width: 40px; padding: 0 8px; border-radius: 10px; text-align: center; font: 600 12px/20px ui-monospace, Consolas, monospace; background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); }
  .http.bad { background: #fdecea; color: var(--xnk-badge); }
  .http.warn { background: var(--xnk-status-pending-bg); color: var(--xnk-status-pending-fg); }
  .result { white-space: nowrap; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--xnk-space-4); margin-bottom: var(--xnk-space-4); }
  .stat { background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: var(--xnk-radius); padding: 12px 16px; }
  .stat span { display: block; color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .stat b { display: block; margin-top: 2px; font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .stat b.bad { color: var(--xnk-badge); }
  .actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; background: var(--xnk-status-cancelled-fg); }
  .dot.ok { background: var(--xnk-status-approved-fg); }
  .dot.warn { background: var(--xnk-status-pending-fg); }
  .dot.error { background: var(--xnk-badge); }
  .method { display: inline-block; padding: 0 7px; border-radius: 4px; font: 600 11.5px/20px ui-monospace, Consolas, monospace; background: var(--xnk-status-cancelled-bg); color: var(--xnk-status-cancelled-fg); }
  .method.post { background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); }
  .path { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; }
  .path code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 360px; }
  .empty { padding: 28px 16px; text-align: center; color: var(--xnk-text-muted); }
  .empty b { display: block; color: var(--xnk-text); margin-bottom: 2px; }
  .keybox { background: var(--xnk-ink); color: #fff; border-radius: var(--xnk-radius); padding: 16px 18px; margin-bottom: var(--xnk-space-4); display: grid; gap: 10px; }
  .keybox-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  .keybox-title { font-weight: 600; }
  .keybox-note { margin: 0; font-size: var(--xnk-text-sm); opacity: 0.8; }
  .keybox code { display: block; word-break: break-all; padding: 10px 12px; border-radius: 6px; background: rgba(255,255,255,0.1); font: 14px/1.5 ui-monospace, Consolas, monospace; user-select: all; }
  .keybox .ghost { border: 1px solid rgba(255,255,255,0.4); background: transparent; color: #fff; padding: 4px 12px; border-radius: var(--xnk-radius-sm); cursor: pointer; font: inherit; font-size: var(--xnk-text-sm); }
  .keybox .ghost:hover { background: rgba(255,255,255,0.12); }
  .num-bad { color: var(--xnk-badge); font-weight: 600; }
  .col-api { max-width: 260px; overflow: hidden; text-overflow: ellipsis; }
  :host ::ng-deep .panel .ant-table { background: transparent; }
  :host ::ng-deep .panel .ant-table-thead > tr > th { background: var(--xnk-paper); color: var(--xnk-text-muted); font-weight: 500; font-size: var(--xnk-text-sm); }
  :host ::ng-deep .panel .ant-table-tbody > tr > td { vertical-align: middle; }
  .icon-btn { width: 28px; height: 28px; padding: 0; display: inline-flex; align-items: center; justify-content: center; color: var(--xnk-text-muted); }
  .icon-btn { border-radius: var(--xnk-radius-sm); }
  .icon-btn:hover:not(:disabled) { color: var(--xnk-text); background: var(--xnk-mist); }
  .icon-btn:disabled { opacity: 0.35; }
  .center { text-align: center; }
  .path-code { color: var(--xnk-text-muted); font-size: 12.5px; }
  .rate-input { width: 110px; }
  .icon-btn.danger:hover:not(:disabled) { color: var(--xnk-badge); }
  .icon-btn xnk-icon { display: inline-flex; width: 16px; height: 16px; }
  .path .icon-btn { width: 24px; height: 24px; }
  :host ::ng-deep .ant-tabs-nav { margin-bottom: var(--xnk-space-4); }
  @media (max-width: 720px) { .form-row { grid-template-columns: 1fr; } }
`;

/**
 * Màn quản trị API common: client và khóa, bật/tắt và giới hạn tốc độ từng API, nhật ký gọi API, và xóa nhật ký
 * theo từng API. Khóa đầy đủ chỉ hiện một lần sau khi tạo hoặc xoay. Route chỉ cho user:manage.
 */
@Component({
  selector: 'xnk-common-api-admin-page',
  imports: [
    DatePipe,
    FormsModule,
    TopbarComponent,
    ApiBuilderComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTooltipDirective,
    XnkIconComponent,
  ],
  providers: [{ provide: COMMON_API_ADMIN_API, useClass: HttpCommonApiAdminApi }],
  styles: [LIST_PAGE_STYLES, COMMON_API_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Quản trị', 'API common']" />

    <div class="head">
      <h1 class="page-title">API common</h1>
      <p class="sub">
        {{ i18n.t('Mỗi API có UUID và khóa truy cập riêng: đối tác gọi POST tới') }}
        <code class="mono">/api/common/v1/&#123;uuid&#125;</code> kèm x-api-key hoặc Basic (mật khẩu
        là khóa của API). "Khóa mã hóa" là tùy chọn: API nào chọn khóa thì phản hồi được mã hóa và
        đối tác phải dùng đúng khóa đó để giải mã. Mỗi lần gọi đều được ghi nhật ký.
      </p>
    </div>

    @if (loadError(); as e) {
      <nz-alert class="alert-gap" nzType="error" nzShowIcon [nzMessage]="e" />
    }

    @if (lastKey(); as k) {
      <section class="keybox" role="alert">
        <div class="keybox-top">
          <span class="keybox-title">Khóa mã hóa của {{ k.client.code }}</span>
          <span class="actions">
            <button type="button" nz-button nzType="default" (click)="copy(k.key)">
              {{ i18n.t('Sao chép khóa') }}
            </button>
            <button type="button" nz-button nzType="default" (click)="lastKey.set(null)">
              {{ i18n.t('Đã lưu, ẩn đi') }}
            </button>
          </span>
        </div>
        <code>{{ k.key }}</code>
        <p class="keybox-note">
          Gửi khóa này cho đối tác để giải mã phản hồi. Bạn có thể xem lại bất cứ lúc nào bằng nút
          "Xem khóa".
        </p>
      </section>
    }

    <nz-tabs [nzSelectedIndex]="tabIndex()" (nzSelectedIndexChange)="tabIndex.set($event)">
      <nz-tab [nzTitle]="tClients">
        <ng-template #tClients
          >{{ i18n.t('Khóa mã hóa') }} <span class="count">{{ clients().length }}</span></ng-template
        >
        <div class="panel">
          <div class="form-row">
            <input
              nz-input
              name="newCode"
              maxlength="64"
              [placeholder]="i18n.t('Mã khóa, vd: doi-tac-abc')"
              [ngModel]="newCode()"
              (ngModelChange)="newCode.set($event)"
            />
            <input
              nz-input
              name="newName"
              maxlength="255"
              [placeholder]="i18n.t('Tên đối tác / mô tả')"
              [ngModel]="newName()"
              (ngModelChange)="newName.set($event)"
            />
            <button
              nz-button
              nzType="primary"
              [disabled]="busy() || !canCreate()"
              (click)="createClient()"
            >
              {{ i18n.t('Tạo khóa mã hóa') }}
            </button>
          </div>
          <p class="panel-note" style="padding: 8px 16px 0">
            Mã gồm chữ thường, số và dấu gạch ngang, từ 3 đến 64 ký tự. Khóa là 32 byte ngẫu nhiên
            (AES-256-GCM), chọn khóa trong cấu hình từng API nếu muốn mã hóa phản hồi.
          </p>
          <nz-table [nzData]="clients()" [nzShowPagination]="false" nzSize="middle">
            <thead>
              <tr>
                <th>{{ i18n.t('Mã') }}</th>
                <th>{{ i18n.t('Tên') }}</th>
                <th>{{ i18n.t('Trạng thái') }}</th>
                <th>{{ i18n.t('Khóa xoay lần cuối') }}</th>
                <th nzWidth="260px">{{ i18n.t('Thao tác') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (c of clients(); track c.id) {
                <tr>
                  <td>{{ c.code }}</td>
                  <td>{{ c.name }}</td>
                  <td>
                    <span class="dot" [class.ok]="c.enabled"></span
                    >{{ c.enabled ? 'Đang bật' : 'Đã tắt' }}
                  </td>
                  <td class="muted">{{ c.rotatedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>
                    <div class="actions">
                      <nz-switch
                        [ngModel]="c.enabled"
                        [nzDisabled]="busy()"
                        (ngModelChange)="toggleClient(c)"
                        [attr.aria-label]="'Bật ' + c.code"
                      />
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn"
                        nz-tooltip
                        [nzTooltipTitle]="i18n.t('Xem khóa')"
                        [attr.aria-label]="i18n.t('Xem khóa')"
                        [disabled]="busy()"
                        (click)="viewClientKey(c)"
                      >
                        <xnk-icon name="eye" />
                      </button>
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn"
                        nz-tooltip
                        [nzTooltipTitle]="c.hasKey ? 'Xoay khóa' : 'Tạo khóa'"
                        [attr.aria-label]="c.hasKey ? 'Xoay khóa' : 'Tạo khóa'"
                        [disabled]="busy()"
                        (click)="requestRotate(c)"
                      >
                        <xnk-icon name="refresh" />
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5">
                    <div class="empty">
                      <b>{{ i18n.t('Chưa có khóa mã hóa nào') }}</b>Không bắt buộc. Nhập mã và tên ở trên rồi bấm
                      "Tạo khóa mã hóa" nếu muốn mã hóa phản hồi của một API.
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>
      </nz-tab>

      <nz-tab [nzTitle]="i18n.t('Cấu hình API (SQL)')">
        <xnk-api-builder
          [endpoints]="endpoints()"
          [clients]="clients()"
          (changed)="loadEndpoints()"
        />
      </nz-tab>

      <nz-tab [nzTitle]="tApis">
        <ng-template #tApis
          >{{ i18n.t('API và giới hạn') }} <span class="count">{{ endpoints().length }}</span></ng-template
        >
        <div class="panel">
          <div class="panel-head">
            <div>
              <div class="panel-title">{{ i18n.t('API đang mở ra ngoài') }}</div>
              <p class="panel-note">
                Chỉ API trong danh sách này mới gọi được. Giới hạn tính theo từng API và từng địa
                chỉ IP gọi tới, mỗi 60 giây. Mỗi API có khóa truy cập riêng.
              </p>
            </div>
          </div>
          <nz-table
            [nzData]="endpoints()"
            [nzShowPagination]="false"
            nzSize="middle"
            [nzScroll]="{ x: '1120px' }"
          >
            <thead>
              <tr>
                <th nzWidth="160px">API</th>
                <th>{{ i18n.t('Đường dẫn') }}</th>
                <th nzWidth="240px">{{ i18n.t('Mô tả') }}</th>
                <th nzWidth="80px" nzAlign="center">{{ i18n.t('Bật') }}</th>
                <th nzWidth="140px">{{ i18n.t('Khóa truy cập') }}</th>
                <th nzWidth="200px">{{ i18n.t('Giới hạn / phút') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (e of endpoints(); track e.code) {
                <tr>
                  <td>{{ e.code }}</td>
                  <td>
                    <span class="path">
                      <span class="method" [class.post]="e.method === 'POST'">{{ e.method }}</span>
                      <code class="mono path-code" [title]="e.path">{{ e.path }}</code>
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn"
                        nz-tooltip
                        [nzTooltipTitle]="i18n.t('Sao chép đường dẫn')"
                        [attr.aria-label]="i18n.t('Sao chép đường dẫn')"
                        (click)="copy(e.path)"
                      >
                        <xnk-icon name="link" />
                      </button>
                    </span>
                  </td>
                  <td>
                    <span [class.muted]="!e.description">{{ e.description || '—' }}</span>
                  </td>
                  <td class="center">
                    <nz-switch
                      [ngModel]="e.enabled"
                      [nzDisabled]="busy()"
                      (ngModelChange)="toggleEndpoint(e)"
                      [attr.aria-label]="'Bật ' + e.code"
                    />
                  </td>
                  <td>
                    <div class="actions">
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn"
                        nz-tooltip
                        [nzTooltipTitle]="i18n.t('Xem khóa')"
                        [attr.aria-label]="i18n.t('Xem khóa')"
                        [disabled]="busy() || !e.hasAccessKey"
                        (click)="viewAccessKey(e)"
                      >
                        <xnk-icon name="eye" />
                      </button>
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn"
                        nz-tooltip
                        [nzTooltipTitle]="e.hasAccessKey ? 'Tạo lại khóa' : 'Cấp khóa'"
                        [attr.aria-label]="e.hasAccessKey ? 'Tạo lại khóa' : 'Cấp khóa'"
                        [disabled]="busy()"
                        (click)="requestRotateAccessKey(e)"
                      >
                        <xnk-icon name="refresh" />
                      </button>
                    </div>
                  </td>
                  <td>
                    <div class="actions">
                      <nz-input-number
                        class="rate-input"
                        [ngModel]="rateDraft(e)"
                        (ngModelChange)="setRateDraft(e.code, $event)"
                        [nzMin]="1"
                        [nzMax]="10000"
                        [nzStep]="10"
                        [nzPrecision]="0"
                        name="rate-{{ e.code }}"
                      />
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn"
                        nz-tooltip
                        [nzTooltipTitle]="i18n.t('Lưu giới hạn')"
                        [attr.aria-label]="i18n.t('Lưu giới hạn')"
                        [disabled]="busy() || !rateChanged(e)"
                        (click)="saveRate(e)"
                      >
                        <xnk-icon name="check" />
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    <div class="empty">
                      <b>{{ i18n.t('Chưa có API nào') }}</b>{{ i18n.t('Tạo API ở tab "Cấu hình API (SQL)".') }}
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>
      </nz-tab>

      <nz-tab [nzTitle]="i18n.t('Nhật ký')">
        <div class="stats">
          <div class="stat">
            <span>{{ i18n.t('Tổng số lần gọi') }}</span><b>{{ totalCalls() }}</b>
          </div>
          <div class="stat">
            <span>{{ i18n.t('Không thành công') }}</span><b [class.bad]="totalFailed() > 0">{{ totalFailed() }}</b>
          </div>
          <div class="stat">
            <span>{{ i18n.t('Tỷ lệ thành công') }}</span><b>{{ successRate() }}</b>
          </div>
        </div>
        <div class="panel">
          <div class="panel-head">
            <div class="panel-title">{{ i18n.t('Tổng hợp theo API') }}</div>
          </div>
          <nz-table [nzData]="summary()" [nzShowPagination]="false" nzSize="middle">
            <thead>
              <tr>
                <th>API</th>
                <th nzWidth="130px" class="num">{{ i18n.t('Số lần gọi') }}</th>
                <th nzWidth="160px" class="num">{{ i18n.t('Không thành công') }}</th>
                <th nzWidth="200px">{{ i18n.t('Gọi gần nhất') }}</th>
                <th nzWidth="200px">{{ i18n.t('Thao tác') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (s of summary(); track s.apiCode) {
                <tr>
                  <td>{{ s.apiCode }}</td>
                  <td class="num">{{ s.total }}</td>
                  <td class="num" [class.num-bad]="s.failed > 0">{{ s.failed }}</td>
                  <td class="muted time">
                    {{
                      s.lastCalledAt
                        ? (s.lastCalledAt | date: 'dd/MM/yyyy HH:mm:ss')
                        : 'Chưa có lần gọi'
                    }}
                  </td>
                  <td>
                    <div class="actions">
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn"
                        nz-tooltip
                        [nzTooltipTitle]="i18n.t('Xem nhật ký của API')"
                        [attr.aria-label]="i18n.t('Xem nhật ký của API')"
                        (click)="filterApi(s.apiCode)"
                      >
                        <xnk-icon name="search" />
                      </button>
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        class="icon-btn danger"
                        nz-tooltip
                        [nzTooltipTitle]="i18n.t('Xóa nhật ký')"
                        [attr.aria-label]="i18n.t('Xóa nhật ký')"
                        [disabled]="busy()"
                        (click)="requestPurge(s)"
                      >
                        <xnk-icon name="trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5">
                    <div class="empty">
                      <b>{{ i18n.t('Chưa có dữ liệu') }}</b>{{ i18n.t('Nhật ký xuất hiện sau lần gọi API đầu tiên.') }}
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>

        <div class="panel">
          <div class="panel-head">
            <div class="panel-title">
              {{ i18n.t('Nhật ký gọi API') }} <span class="count">{{ logs().length }}</span>
            </div>
          </div>
          <div class="filters">
            <nz-select [ngModel]="fApi()" (ngModelChange)="fApi.set($event)" name="fApi">
              <nz-option nzValue="" nzLabel="Tất cả API" />
              @for (e of endpoints(); track e.code) {
                <nz-option [nzValue]="e.code" [nzLabel]="e.code" />
              }
            </nz-select>
            <input
              nz-input
              name="fClient"
              maxlength="64"
              [placeholder]="i18n.t('Mã client')"
              [ngModel]="fClient()"
              (ngModelChange)="fClient.set($event)"
            />
            <nz-select
              [ngModel]="fOutcome()"
              (ngModelChange)="fOutcome.set($event)"
              name="fOutcome"
            >
              @for (o of outcomes; track o.value) {
                <nz-option [nzValue]="o.value" [nzLabel]="o.label" />
              }
            </nz-select>
            <button nz-button nzType="primary" [disabled]="busy()" (click)="loadLogs()">{{ i18n.t('Tìm') }}</button>
            <span class="spacer"></span>
            <span class="muted">{{ logs().length }} bản ghi gần nhất</span>
          </div>
          <nz-table
            [nzData]="logs()"
            [nzShowPagination]="false"
            nzSize="small"
            [nzScroll]="{ x: '1100px' }"
          >
            <thead>
              <tr>
                <th nzWidth="170px">{{ i18n.t('Thời điểm') }}</th>
                <th nzWidth="130px">API</th>
                <th nzWidth="110px">Client</th>
                <th>{{ i18n.t('Yêu cầu') }}</th>
                <th nzWidth="80px">HTTP</th>
                <th nzWidth="190px">{{ i18n.t('Kết quả') }}</th>
                <th nzWidth="80px" class="num">ms</th>
                <th nzWidth="150px">IP</th>
              </tr>
            </thead>
            <tbody>
              @for (l of logs(); track l.id) {
                <tr>
                  <td class="time">
                    {{ l.occurredAt | date: 'dd/MM/yyyy'
                    }}<small>{{ l.occurredAt | date: 'HH:mm:ss' }}</small>
                  </td>
                  <td class="mono col-api">{{ l.apiCode ?? '—' }}</td>
                  <td>{{ l.clientCode ?? '—' }}</td>
                  <td>
                    <span class="path">
                      <span class="method" [class.post]="l.method === 'POST'">{{ l.method }}</span>
                      <code class="mono" [title]="callLabel(l)">{{ l.path }}</code>
                    </span>
                  </td>
                  <td>
                    <span
                      class="http"
                      [class.bad]="l.status >= 500 || l.status === 401 || l.status === 403"
                      [class.warn]="
                        l.status >= 400 && l.status < 500 && l.status !== 401 && l.status !== 403
                      "
                      >{{ l.status }}</span
                    >
                  </td>
                  <td class="result">
                    <span class="dot" [class]="'dot ' + toneOf(l.outcome)"></span
                    >{{ outcomeText(l.outcome) }}
                  </td>
                  <td class="num muted">{{ l.durationMs }}</td>
                  <td>{{ l.remoteIp ?? '—' }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8">
                    <div class="empty">
                      <b>{{ i18n.t('Không có lần gọi nào khớp') }}</b>{{ i18n.t('Đổi bộ lọc hoặc bấm "Tìm" để tải lại.') }}
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>
      </nz-tab>
    </nz-tabs>
  `,
})
export class CommonApiAdminPageComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api: CommonApiAdminApi = inject(COMMON_API_ADMIN_API);
  private readonly modal = inject(NzModalService);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly outcomes = OUTCOME_OPTIONS;
  readonly callLabel = callLabel;
  readonly outcomeText = outcomeLabel;

  readonly tabIndex = signal(0);
  readonly busy = signal(false);
  readonly loadError = signal<string | null>(null);

  readonly clients = signal<CommonApiClient[]>([]);
  readonly endpoints = signal<CommonApiEndpoint[]>([]);
  readonly summary = signal<CommonApiSummary[]>([]);
  readonly logs = signal<CommonApiLog[]>([]);
  readonly totalCalls = computed(() => this.summary().reduce((n, s) => n + s.total, 0));
  readonly totalFailed = computed(() => this.summary().reduce((n, s) => n + s.failed, 0));
  readonly successRate = computed(() => {
    const t = this.totalCalls();
    return t === 0 ? '—' : `${Math.round(((t - this.totalFailed()) / t) * 100)}%`;
  });
  readonly lastKey = signal<CreatedCommonApiClient | null>(null);

  readonly newCode = signal('');
  readonly newName = signal('');
  readonly fApi = signal('');
  readonly fClient = signal('');
  readonly fOutcome = signal('');

  private readonly rateDrafts = new Map<string, number>();

  readonly toneOf = (outcome: string): string => outcomeTone(outcome);

  viewClientKey(client: CommonApiClient): void {
    this.run(
      this.api.clientKey(client.id),
      (r) =>
        showSecret(
          this.modal,
          this.message,
          `Khóa mã hóa của "${client.code}"`,
          r.key,
          'Client này chưa có khóa mã hóa. Bấm "Tạo khóa" để sinh khóa.',
        ),
      'Không lấy được khóa.',
    );
  }

  viewAccessKey(endpoint: CommonApiEndpoint): void {
    this.run(
      this.api.endpointAccessKey(endpoint.code),
      (r) =>
        showSecret(
          this.modal,
          this.message,
          `Khóa truy cập của API "${endpoint.code}"`,
          r.accessKey,
          'API này chưa có khóa truy cập. Bấm "Cấp khóa" để sinh khóa.',
        ),
      'Không lấy được khóa.',
    );
  }

  requestRotateAccessKey(endpoint: CommonApiEndpoint): void {
    const create = !endpoint.hasAccessKey;
    this.modal.confirm({
      nzTitle: create
        ? `Cấp khóa truy cập cho "${endpoint.code}"?`
        : `Tạo lại khóa truy cập của "${endpoint.code}"?`,
      nzContent: create
        ? 'API chưa có khóa nên mọi lời gọi đang bị từ chối. Khóa mới có thể xem lại bất cứ lúc nào.'
        : 'Khóa cũ hết hiệu lực ngay. Đối tác phải dùng khóa mới trước khi gọi tiếp.',
      nzOkText: create ? 'Cấp khóa' : 'Tạo lại',
      nzCancelText: 'Hủy',
      nzOnOk: () =>
        this.run(
          this.api.rotateAccessKey(endpoint.code),
          (r) => {
            this.loadEndpoints();
            showSecret(
              this.modal,
              this.message,
              `Khóa truy cập mới của "${endpoint.code}"`,
              r.accessKey,
              '',
            );
          },
          'Không tạo được khóa.',
        ),
    });
  }

  copy(text: string): void {
    void navigator.clipboard.writeText(text).then(
      () => this.message.success('Đã sao chép.'),
      () => this.message.error('Không sao chép được, hãy chọn và sao chép thủ công.'),
    );
  }

  ngOnInit(): void {
    this.loadClients();
    this.loadEndpoints();
    this.loadSummary();
    this.loadLogs();
  }

  canCreate(): boolean {
    return isValidClientCode(this.newCode()) && this.newName().trim() !== '';
  }

  createClient(): void {
    if (!this.canCreate()) return;
    const code = this.newCode().trim();
    this.run(
      this.api.createClient(code, this.newName().trim()),
      (created) => {
        this.lastKey.set(created);
        this.newCode.set('');
        this.newName.set('');
        this.message.success(`Đã tạo khóa mã hóa "${code}".`);
        this.loadClients();
      },
      'Không tạo được client.',
    );
  }

  requestRotate(client: CommonApiClient): void {
    const text = rotateConfirmText(client.code);
    this.modal.confirm({
      nzTitle: text.title,
      nzContent: text.content,
      nzOkText: 'Xoay khóa',
      nzCancelText: 'Hủy',
      nzOnOk: () =>
        this.run(
          this.api.rotateKey(client.id),
          (created) => {
            this.lastKey.set(created);
            this.message.success(`Đã xoay khóa mã hóa của "${client.code}".`);
            this.loadClients();
          },
          'Không xoay được khóa.',
        ),
    });
  }

  toggleClient(client: CommonApiClient): void {
    this.run(
      this.api.setClientEnabled(client.id, !client.enabled),
      () => {
        this.message.success(`Đã ${client.enabled ? 'tắt' : 'bật'} client "${client.code}".`);
        this.loadClients();
      },
      'Không đổi được trạng thái client.',
    );
  }

  toggleEndpoint(endpoint: CommonApiEndpoint): void {
    this.run(
      this.api.updateEndpoint(endpoint.code, { enabled: !endpoint.enabled }),
      () => {
        this.message.success(`Đã ${endpoint.enabled ? 'tắt' : 'bật'} API "${endpoint.code}".`);
        this.loadEndpoints();
      },
      'Không đổi được trạng thái API.',
    );
  }

  rateDraft(endpoint: CommonApiEndpoint): number {
    return this.rateDrafts.get(endpoint.code) ?? endpoint.rateLimitPerMinute;
  }

  setRateDraft(code: string, value: number | null): void {
    if (value !== null) this.rateDrafts.set(code, Number(value));
  }

  rateChanged(endpoint: CommonApiEndpoint): boolean {
    return this.rateDraft(endpoint) !== endpoint.rateLimitPerMinute;
  }

  saveRate(endpoint: CommonApiEndpoint): void {
    const value = this.rateDraft(endpoint);
    if (!isValidRateLimit(value)) {
      this.message.error('Giới hạn phải là số nguyên từ 1 đến 10000 lần/phút.');
      return;
    }
    this.run(
      this.api.updateEndpoint(endpoint.code, { rateLimitPerMinute: value }),
      () => {
        this.rateDrafts.delete(endpoint.code);
        this.message.success(`Đã đặt giới hạn ${value} lần/phút cho "${endpoint.code}".`);
        this.loadEndpoints();
      },
      'Không lưu được giới hạn.',
    );
  }

  filterApi(apiCode: string): void {
    this.fApi.set(apiCode);
    this.fOutcome.set('');
    this.tabIndex.set(3);
    this.loadLogs();
  }

  loadLogs(): void {
    this.api
      .logs({
        apiCode: this.fApi() || undefined,
        clientCode: this.fClient().trim() || undefined,
        outcome: this.fOutcome() || undefined,
        limit: 100,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.logs.set(rows),
        error: (err: unknown) =>
          this.message.error(commonApiErrorDetail(err) ?? 'Không tải được nhật ký.'),
      });
  }

  requestPurge(row: CommonApiSummary): void {
    const text = purgeConfirmText(row.apiCode);
    this.modal.confirm({
      nzTitle: text.title,
      nzContent: text.content,
      nzOkText: 'Xóa nhật ký',
      nzOkDanger: true,
      nzCancelText: 'Hủy',
      nzOnOk: () =>
        this.run(
          this.api.purgeLogs(row.apiCode),
          (r) => {
            this.message.success(`Đã xóa ${r.deleted} dòng nhật ký của "${row.apiCode}".`);
            this.loadSummary();
            this.loadLogs();
          },
          'Không xóa được nhật ký.',
        ),
    });
  }

  private loadClients(): void {
    this.api
      .clients()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.clients.set(rows),
        error: (err: unknown) => this.showLoadError(err, 'Không tải được danh sách client.'),
      });
  }

  loadEndpoints(): void {
    this.api
      .endpoints()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.endpoints.set(rows),
        error: (err: unknown) => this.showLoadError(err, 'Không tải được danh sách API.'),
      });
  }

  private loadSummary(): void {
    this.api
      .summary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.summary.set(rows),
        error: (err: unknown) => this.showLoadError(err, 'Không tải được tổng hợp nhật ký.'),
      });
  }

  private showLoadError(err: unknown, fallback: string): void {
    this.loadError.set(commonApiErrorDetail(err) ?? fallback);
  }

  private run<T>(call: Observable<T>, onOk: (r: T) => void, fallback: string): void {
    this.busy.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        this.busy.set(false);
        onOk(r);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.message.error(commonApiErrorDetail(err) ?? fallback);
      },
    });
  }
}
