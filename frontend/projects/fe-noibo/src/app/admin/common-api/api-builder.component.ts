import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipDirective } from 'ng-zorro-antd/tooltip';
import { XnkIconComponent, XnkI18n } from 'shared-ui';
import { COMMON_API_ADMIN_API } from './common-api.api';
import type {
  CommonApiClient,
  CommonApiEndpoint,
  CommonApiTable,
  CommonApiTestResult,
} from './common-api.logic';
import { showSecret } from './secret-dialog';
import {
  commonApiErrorDetail,
  isSelectSql,
  isValidApiCode,
  postmanGuide,
  selectTemplate,
  sqlParamNames,
} from './common-api.logic';

const STYLES = `
  .panel { background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: var(--xnk-radius); overflow: hidden; }
  .panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px 16px; border-bottom: 1px solid var(--xnk-rule); }
  .panel-title { font-weight: 600; }
  .panel-note { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); margin: 2px 0 0; }
  .count { display: inline-block; min-width: 20px; margin-left: 6px; padding: 0 6px; border-radius: 10px; background: var(--xnk-selected); color: var(--xnk-text-muted); font-size: 12px; line-height: 20px; text-align: center; font-weight: 400; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; background: var(--xnk-status-cancelled-fg); }
  .dot.ok { background: var(--xnk-status-approved-fg); }
  .path { display: inline-flex; align-items: center; gap: 6px; }
  .copy { border: 0; background: transparent; color: var(--xnk-harbor); cursor: pointer; font: inherit; font-size: var(--xnk-text-sm); padding: 0 4px; }
  .copy:hover { text-decoration: underline; }
  .copy:focus-visible { outline: 2px solid var(--xnk-focus); outline-offset: 2px; border-radius: 3px; }
  .icon-btn { width: 28px; height: 28px; padding: 0; display: inline-flex; align-items: center; justify-content: center; color: var(--xnk-text-muted); border-radius: var(--xnk-radius-sm); }
  .icon-btn:hover:not(:disabled) { color: var(--xnk-text); background: var(--xnk-mist); }
  .icon-btn.danger:hover:not(:disabled) { color: var(--xnk-badge); }
  .icon-btn:disabled { opacity: 0.35; }
  .icon-btn xnk-icon { display: inline-flex; width: 16px; height: 16px; }
  .path .icon-btn { width: 24px; height: 24px; }
  .empty { padding: 28px 16px; text-align: center; color: var(--xnk-text-muted); }
  .empty b { display: block; color: var(--xnk-text); margin-bottom: 2px; }
  :host ::ng-deep .panel .ant-table { background: transparent; }
  :host ::ng-deep .panel .ant-table-thead > tr > th { background: var(--xnk-paper); color: var(--xnk-text-muted); font-weight: 500; font-size: var(--xnk-text-sm); }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; }
  .hint { color: var(--xnk-text-muted, #6b7280); font-size: 13px; margin: 6px 0 0; }
  .muted { color: var(--xnk-text-muted, #6b7280); font-size: 13px; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .field label { display: block; font-weight: 500; font-size: 13px; margin-bottom: 6px; }
  .opt { font-weight: 400; color: var(--xnk-text-muted, #6b7280); }
  .grid { display: grid; grid-template-columns: 1.1fr 1.6fr 160px; gap: 16px; margin-bottom: 16px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; }
  textarea.sql { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; line-height: 1.55; min-height: 240px; background: #fafafa; }
  textarea.sql-count { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; background: #fafafa; }
  .pane { padding: 4px 24px 20px; max-height: 66vh; overflow-y: auto; }
  .box { border: 1px solid rgba(0,0,0,0.08); background: #fafafa; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; }
  .box-title { font-weight: 600; font-size: 13px; margin-bottom: 8px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; align-items: center; }
  .chip { cursor: pointer; border: 1px solid rgba(0,0,0,0.12); background: #fff; border-radius: 14px; padding: 1px 10px; font-size: 12px; }
  .chip:hover { border-color: #1677ff; color: #1677ff; }
  .chip small { margin-left: 6px; color: var(--xnk-text-muted, #6b7280); font-size: 11px; }
  .err { color: #cf1322; font-size: 13px; margin-top: 6px; }
  .box-err { background: #fff1f0; border: 1px solid #ffa39e; border-radius: 6px; padding: 8px 12px; margin-bottom: 12px; }
  .warn { background: #fffbe6; border: 1px solid #ffe58f; border-radius: 6px; padding: 8px 12px; margin-bottom: 12px; font-size: 13px; }
  .params { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
  .run-bar { display: flex; align-items: center; gap: 12px; margin: 4px 0 12px; }
  .view-switch { display: flex; gap: 6px; margin-bottom: 8px; }
  .result-wrap { overflow: auto; max-height: 40vh; border: 1px solid rgba(0,0,0,0.1); border-radius: 8px; }
  table.result { border-collapse: collapse; width: max-content; min-width: 100%; font-size: 12.5px; }
  table.result th { position: sticky; top: 0; background: #f5f5f5; text-align: left; padding: 7px 12px; border-bottom: 1px solid rgba(0,0,0,0.1); white-space: nowrap; font-family: ui-monospace, Consolas, monospace; }
  table.result td { padding: 6px 12px; border-bottom: 1px solid rgba(0,0,0,0.06); white-space: nowrap; max-width: 320px; overflow: hidden; text-overflow: ellipsis; }
  table.result td.num { text-align: right; font-variant-numeric: tabular-nums; }
  table.result tr:hover td { background: #fafcff; }
  pre.out { margin: 0; padding: 12px; border-radius: 8px; background: #f5f5f5; max-height: 40vh; overflow: auto; font-size: 12.5px; white-space: pre-wrap; word-break: break-all; }
  .copy-block { margin-top: 16px; }
  .copy-head { display: flex; justify-content: space-between; align-items: center; font-weight: 600; font-size: 13px; margin-bottom: 6px; }
  .steps { display: grid; gap: 8px; margin: 12px 0 4px; font-size: 13.5px; }
  .steps b:first-child { display: inline-grid; place-items: center; width: 20px; height: 20px; margin-right: 8px; border-radius: 50%; background: #1677ff; color: #fff; font-size: 12px; }
  details.help { margin-top: 16px; font-size: 13px; }
  details.help summary { cursor: pointer; color: #1677ff; }
  .m-title { display: flex; align-items: center; gap: 10px; }
  .m-code { background: #f0f0f0; border-radius: 4px; padding: 1px 8px; font-weight: 400; }
  .m-footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .hint code { margin-right: 8px; }
  /* Mọi ô nhập trong popup dùng cùng một độ bo góc. */
  ::ng-deep .api-builder-modal .ant-input,
  ::ng-deep .api-builder-modal .ant-input-affix-wrapper,
  ::ng-deep .api-builder-modal .ant-input-number,
  ::ng-deep .api-builder-modal .ant-select .ant-select-selector,
  ::ng-deep .api-builder-modal textarea.ant-input,
  ::ng-deep .api-builder-modal .ant-btn { border-radius: var(--xnk-radius-sm); }
  /* Popup render trong overlay ngoài :host nên cần ::ng-deep không kèm :host. */
  ::ng-deep .api-builder-modal .ant-modal-body { padding: 0; }
  ::ng-deep .api-builder-modal .ant-modal-header { padding: 16px 24px; }
  ::ng-deep .api-builder-modal .ant-modal-footer { padding: 12px 24px; }
  ::ng-deep .api-builder-modal .m-tabs > .ant-tabs-nav { margin: 0; padding: 0 24px; }
  ::ng-deep .api-builder-modal .m-tabs .ant-tabs-tab { padding: 12px 2px; }
  ::ng-deep .api-builder-modal .m-tabs .ant-tabs-tab + .ant-tabs-tab { margin-left: 28px; }
  ::ng-deep .api-builder-modal .m-tabs .ant-tabs-content-holder { padding-top: 20px; }
`;

/**
 * Cấu hình API động: đặt mã, SQL dữ liệu, SQL count và tham số; chạy thử xem JSON trả ra; xem cách gọi bằng
 * Postman/curl. SQL chỉ nhận SELECT/WITH, tham số viết dạng :ten, hệ thống tự cấp :page và :size.
 */
@Component({
  selector: 'xnk-api-builder',
  imports: [
    FormsModule,
    NzSelectModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzTooltipDirective,
    XnkIconComponent,
  ],
  styles: [STYLES],
  template: `
    <div class="panel">
      <div class="panel-head">
        <div>
          <div class="panel-title">
            {{ i18n.t('API động') }} <span class="count">{{ customs().length }}</span>
          </div>
          <p class="panel-note">
            {{ i18n.t('Mỗi API chạy một câu SELECT và gọi bằng') }} <b>POST</b> {{ i18n.t('tới') }}
            <code class="mono">/api/common/v1/&#123;uuid&#125;</code>{{ i18n.t('. UUID là khóa của API.') }}
          </p>
        </div>
        <button nz-button nzType="primary" (click)="startNew()">{{ i18n.t('Thêm API') }}</button>
      </div>
      <nz-table [nzData]="customs()" [nzShowPagination]="false" nzSize="middle">
        <thead>
          <tr>
            <th>{{ i18n.t('Mã API') }}</th>
            <th>{{ i18n.t('UUID (khóa gọi)') }}</th>
            <th>{{ i18n.t('Tham số') }}</th>
            <th>{{ i18n.t('Mô tả') }}</th>
            <th nzWidth="110px">{{ i18n.t('Mã hóa') }}</th>
            <th nzWidth="100px">{{ i18n.t('Trạng thái') }}</th>
            <th nzWidth="110px">{{ i18n.t('Thao tác') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (e of customs(); track e.code) {
            <tr>
              <td>{{ e.code }}</td>
              <td>
                <span class="path">
                  <code class="mono">{{ e.id }}</code>
                  <button
                    nz-button
                    nzType="text"
                    nzSize="small"
                    class="icon-btn"
                    nz-tooltip
                    [nzTooltipTitle]="i18n.t('Sao chép UUID')"
                    [attr.aria-label]="i18n.t('Sao chép UUID')"
                    (click)="copy(e.id)"
                  >
                    <xnk-icon name="link" />
                  </button>
                </span>
              </td>
              <td>{{ e.params.join(', ') || '—' }}</td>
              <td>{{ e.description }}</td>
              <td>{{ e.encryptionClientCode ?? '—' }}</td>
              <td>
                <span class="dot" [class.ok]="e.enabled"></span>{{ e.enabled ? 'Bật' : 'Tắt' }}
              </td>
              <td>
                <div class="actions">
                  <button
                    nz-button
                    nzType="text"
                    nzSize="small"
                    class="icon-btn"
                    nz-tooltip
                    [nzTooltipTitle]="i18n.t('Sửa')"
                    [attr.aria-label]="i18n.t('Sửa')"
                    (click)="edit(e)"
                  >
                    <xnk-icon name="edit" />
                  </button>
                  <button
                    nz-button
                    nzType="text"
                    nzSize="small"
                    class="icon-btn danger"
                    nz-tooltip
                    [nzTooltipTitle]="i18n.t('Xóa')"
                    [attr.aria-label]="i18n.t('Xóa')"
                    [disabled]="busy()"
                    (click)="remove(e)"
                  >
                    <xnk-icon name="trash" />
                  </button>
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">
                <div class="empty">
                  <b>{{ i18n.t('Chưa có API động nào') }}</b>{{ i18n.t('Bấm "Thêm API", chọn bảng, viết SELECT rồi chạy thử.') }}
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </div>

    <nz-modal
      [nzVisible]="editing()"
      [nzTitle]="titleTpl"
      [nzFooter]="footerTpl"
      [nzWidth]="1080"
      [nzMaskClosable]="false"
      [nzCentered]="true"
      nzClassName="api-builder-modal"
      [nzBodyStyle]="{ padding: '0' }"
      (nzOnCancel)="editing.set(false)"
    >
      <ng-template #titleTpl>
        <div class="m-title">
          <span>{{ isNew() && !savedId() ? 'Thêm API động' : 'Sửa API' }}</span>
          @if (code()) {
            <span class="m-code mono">{{ code() }}</span>
          }
          @if (savedId()) {
            <nz-tag nzColor="green">{{ i18n.t('Đã lưu') }}</nz-tag>
          }
        </div>
      </ng-template>

      <ng-container *nzModalContent>
        <nz-tabs
          class="m-tabs"
          [nzSelectedIndex]="tab()"
          (nzSelectedIndexChange)="tab.set($event)"
          nzSize="large"
        >
          <nz-tab [nzTitle]="i18n.t('1. Cấu hình')">
            <div class="pane">
              <div class="grid">
                <div class="field">
                  <label for="b-code">{{ i18n.t('Mã API') }}</label>
                  <input
                    nz-input
                    id="b-code"
                    maxlength="64"
                    placeholder="vd: danh-sach-hop-dong"
                    [disabled]="!isNew() || !!savedId()"
                    [ngModel]="code()"
                    (ngModelChange)="code.set($event)"
                  />
                </div>
                <div class="field">
                  <label for="b-desc">{{ i18n.t('Mô tả') }}</label>
                  <input
                    nz-input
                    id="b-desc"
                    maxlength="500"
                    [placeholder]="i18n.t('API này trả về gì')"
                    [ngModel]="description()"
                    (ngModelChange)="description.set($event)"
                  />
                </div>
                <div class="field">
                  <label for="b-rate">{{ i18n.t('Giới hạn / phút') }}</label>
                  <nz-input-number
                    id="b-rate"
                    style="width: 100%"
                    [nzMin]="1"
                    [nzMax]="10000"
                    [nzPrecision]="0"
                    [disabled]="!isNew() || !!savedId()"
                    [ngModel]="rate()"
                    (ngModelChange)="rate.set($event ?? 60)"
                  />
                </div>
              </div>

              <div class="box">
                <div class="box-title">{{ i18n.t('Bảo mật') }}</div>
                <div class="two" style="margin-top: 0">
                  <div class="field">
                    <label>{{ i18n.t('Khóa truy cập của API này') }}</label>
                    @if (savedId()) {
                      <div class="actions">
                        <button nz-button nzSize="small" (click)="viewAccessKey()">{{ i18n.t('Xem khóa') }}</button>
                        <button nz-button nzSize="small" (click)="rotateAccessKey()">
                          {{ i18n.t('Tạo lại khóa') }}
                        </button>
                      </div>
                    } @else {
                      <div class="hint" style="margin-top: 0">
                        {{ i18n.t('Khóa tự sinh khi bạn bấm "Tạo API", xem lại được ở đây và ở tab Cách gọi.') }}
                      </div>
                    }
                    <div class="hint">
                      {{ i18n.t('Gửi kèm header') }} <code>x-api-key</code>, hoặc Basic Auth với mật khẩu là khóa
                      (tên người dùng tùy ý).
                    </div>
                  </div>
                  <div class="field">
                    <label>{{ i18n.t('Mã hóa phản hồi') }} <span class="opt">{{ i18n.t('(không bắt buộc)') }}</span></label>
                    <nz-select
                      nzAllowClear
                      style="width: 100%"
                      nzPlaceHolder="Không mã hóa, trả JSON bản rõ"
                      [ngModel]="encryptionClientId()"
                      (ngModelChange)="encryptionClientId.set($event ?? null)"
                      name="encClient"
                    >
                      @for (c of encryptionClients(); track c.id) {
                        <nz-option [nzValue]="c.id" [nzLabel]="c.code + ' · ' + c.name" />
                      }
                    </nz-select>
                    <div class="hint">
                      Chọn một khóa ở tab "Khóa mã hóa": phản hồi được mã hóa AES-256-GCM, đối tác
                      phải dùng đúng khóa đó để giải mã.
                    </div>
                  </div>
                </div>
              </div>

              <div class="box">
                <div class="box-title">{{ i18n.t('Chọn nhanh bảng và cột') }}</div>
                <nz-select
                  nzShowSearch
                  nzAllowClear
                  nzPlaceHolder="Gõ để tìm bảng, vd: trade.contract"
                  style="width: 100%"
                  [ngModel]="pickedTable()"
                  (ngModelChange)="pickedTable.set($event)"
                  name="pickTable"
                >
                  @for (t of tables(); track t.schema + '.' + t.table) {
                    <nz-option
                      [nzValue]="t.schema + '.' + t.table"
                      [nzLabel]="t.schema + '.' + t.table"
                    />
                  }
                </nz-select>
                @if (picked(); as t) {
                  <div class="chips">
                    <button nz-button nzSize="small" nzType="primary" (click)="useTemplate(t)">
                      {{ i18n.t('Chèn SELECT mẫu') }}
                    </button>
                    @for (c of t.columns; track c.name) {
                      <span class="chip mono" [title]="c.type" (click)="insertText(c.name)"
                        >{{ c.name }}<small>{{ c.type }}</small></span
                      >
                    }
                  </div>
                }
              </div>

              <div class="field">
                <label for="b-sql">{{ i18n.t('SQL dữ liệu') }}</label>
                <textarea
                  nz-input
                  class="sql"
                  id="b-sql"
                  spellcheck="false"
                  rows="12"
                  placeholder="SELECT id, code, status FROM logistics.shipment WHERE (:status::text IS NULL OR status = :status) ORDER BY created_at DESC"
                  [ngModel]="sqlData()"
                  (ngModelChange)="sqlData.set($event)"
                ></textarea>
                @if (!sqlOk() && sqlData().trim() !== '') {
                  <div class="err">
                    {{ i18n.t('SQL phải bắt đầu bằng SELECT hoặc WITH và chỉ có một câu lệnh.') }}
                  </div>
                }
                @if (paramNames().length > 0) {
                  <div class="hint">
                    Tham số phát hiện:
                    @for (p of paramNames(); track p) {
                      <code>{{ p }}</code>
                    }
                  </div>
                }
              </div>

              <div class="two">
                <div class="field">
                  <label for="b-count">SQL count <span class="opt">{{ i18n.t('(không bắt buộc)') }}</span></label>
                  <textarea
                    nz-input
                    class="sql-count"
                    id="b-count"
                    spellcheck="false"
                    rows="4"
                    [placeholder]="i18n.t('Để trống để tự đếm từ SQL dữ liệu')"
                    [ngModel]="sqlCount()"
                    (ngModelChange)="sqlCount.set($event)"
                  ></textarea>
                  <div class="hint">
                    {{ i18n.t('Dùng chung tham số với SQL dữ liệu và phải trả đúng một số.') }}
                  </div>
                </div>
                <div class="field">
                  <label>{{ i18n.t('Cột cần giải mã') }}</label>
                  <nz-select
                    nzMode="tags"
                    nzAllowClear
                    style="width: 100%"
                    nzPlaceHolder="Gõ tên cột rồi Enter, vd: total_value"
                    [ngModel]="decryptColumns()"
                    (ngModelChange)="decryptColumns.set($event ?? [])"
                    name="decryptColumns"
                  >
                    @for (c of columnSuggestions(); track c) {
                      <nz-option [nzValue]="c" [nzLabel]="c" />
                    }
                  </nz-select>
                  <div class="hint">
                    {{ i18n.t('Dùng tên cột (alias) trong kết quả. Cột') }} <code>enc:v1:...</code> được giải mã
                    trước khi trả JSON; cột khác giữ nguyên.
                  </div>
                </div>
              </div>

              <details class="help">
                <summary>{{ i18n.t('Cách viết tham số và bộ lọc tùy chọn') }}</summary>
                <p>
                  {{ i18n.t('Mọi API động gọi bằng') }} <b>POST</b> <code>/api/common/v1/&#123;uuid&#125;</code> với
                  body <code>&#123; "page", "size", "params" &#125;</code>. Tham số không gửi sẽ là
                  null.
                </p>
                <ul>
                  <li>{{ i18n.t('Lọc tùy chọn:') }} <code>(:status::text IS NULL OR status = :status)</code></li>
                  <li>{{ i18n.t('Tìm gần đúng:') }} <code>name ILIKE :q</code>{{ i18n.t(', gửi') }} <code>"%abc%"</code></li>
                  <li>
                    {{ i18n.t('Khoảng ngày:') }}
                    <code>created_at BETWEEN :from::timestamptz AND :to::timestamptz</code>
                  </li>
                </ul>
              </details>
            </div>
          </nz-tab>

          <nz-tab [nzTitle]="i18n.t('2. Chạy thử')">
            <div class="pane">
              @if (paramNames().length > 0) {
                <div class="box">
                  <div class="box-title">{{ i18n.t('Giá trị tham số (để trống = null)') }}</div>
                  <div class="params">
                    @for (p of paramNames(); track p) {
                      <div class="field">
                        <label class="mono" [attr.for]="'tp-' + p">{{ p }}</label>
                        <input
                          nz-input
                          [id]="'tp-' + p"
                          [ngModel]="sample()[p] ?? ''"
                          (ngModelChange)="setSample(p, $event)"
                        />
                      </div>
                    }
                  </div>
                </div>
              } @else {
                <div class="hint">{{ i18n.t('SQL này không có tham số.') }}</div>
              }
              <div class="run-bar">
                <button
                  nz-button
                  nzType="primary"
                  [disabled]="busy() || !sqlOk() || sqlData().trim() === ''"
                  (click)="test()"
                >
                  {{ i18n.t('Chạy thử') }}
                </button>
                @if (result(); as r) {
                  <span class="muted"
                    >{{ i18n.t('Hiện tối đa 10 dòng đầu · tổng') }} <b>{{ r.total }}</b> {{ i18n.t('dòng') }}</span
                  >
                }
              </div>
              @if (testError(); as err) {
                <div class="err box-err">{{ err }}</div>
              }
              @if (result(); as r) {
                @if (r.stillEncrypted?.length) {
                  <div class="warn">
                    {{ i18n.t('Cột còn mã hóa, chưa khai báo giải mã:') }}
                    <b>{{ r.stillEncrypted!.join(', ') }}</b>. Thêm vào "Cột cần giải mã" ở tab Cấu
                    hình.
                  </div>
                }
                <div class="view-switch">
                  <button
                    nz-button
                    nzSize="small"
                    [nzType]="view() === 'table' ? 'primary' : 'default'"
                    (click)="view.set('table')"
                  >
                    {{ i18n.t('Bảng') }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    [nzType]="view() === 'json' ? 'primary' : 'default'"
                    (click)="view.set('json')"
                  >
                    JSON
                  </button>
                </div>
                @if (view() === 'table') {
                  <div class="result-wrap">
                    <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" class="result">
                      <thead>
                        <tr>
                          @for (c of resultColumns(); track c) {
                            <th>{{ c }}</th>
                          }
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of r.data; track $index) {
                          <tr>
                            @for (c of resultColumns(); track c) {
                              <td [class.num]="isNum(row[c])">{{ cell(row[c]) }}</td>
                            }
                          </tr>
                        } @empty {
                          <tr>
                            <td [attr.colspan]="1" class="muted">{{ i18n.t('Không có dòng nào.') }}</td>
                          </tr>
                        }
                      </tbody>
                    </nz-table>
                  </div>
                } @else {
                  <pre class="out">{{ json(r) }}</pre>
                }
              }
            </div>
          </nz-tab>

          <nz-tab [nzDisabled]="!guide()" [nzTitle]="i18n.t('3. Cách gọi (Postman)')">
            <div class="pane">
              @if (guide(); as g) {
                <div class="hint">{{ i18n.t('API phải đang bật. Khóa truy cập là khóa riêng của API này.') }}</div>
                <div class="steps">
                  <div>
                    <b>1</b> {{ i18n.t('Tạo request') }} <b>POST</b>{{ i18n.t(', dán URL bên dưới (UUID là khóa của API này).') }}
                  </div>
                  <div>
                    <b>2</b> Headers: <code>x-api-key</code> = khóa truy cập bên dưới (hoặc Basic
                    Auth: tên người dùng tùy ý, mật khẩu = khóa).
                  </div>
                  <div>
                    <b>3</b> {{ i18n.t('Body: chọn raw, JSON, dán body bên dưới rồi sửa') }} <code>params</code>.
                    <code>size</code> {{ i18n.t('tối đa 1000.') }}
                  </div>
                  @if (encryptionClientId()) {
                    <div>
                      <b>4</b> {{ i18n.t('Phản hồi được mã hóa: giải mã trường') }} <code>payload</code> bằng khóa
                      mã hóa (xem ở tab "Khóa mã hóa").
                    </div>
                  }
                </div>
                <div class="copy-block">
                  <div class="copy-head">
                    <span>{{ i18n.t('Khóa truy cập (x-api-key)') }}</span>
                    @if (accessKey()) {
                      <button nz-button nzSize="small" (click)="copy(accessKey()!)">
                        {{ i18n.t('Sao chép') }}
                      </button>
                    }
                  </div>
                  <pre class="out mono">{{
                    accessKey() ?? 'API chưa có khóa: bấm "Tạo lại khóa" ở tab Cấu hình.'
                  }}</pre>
                </div>
                <div class="copy-block">
                  <div class="copy-head">
                    <span>URL</span
                    ><button nz-button nzSize="small" (click)="copy(g.url)">{{ i18n.t('Sao chép') }}</button>
                  </div>
                  <pre class="out mono">{{ g.url }}</pre>
                </div>
                <div class="copy-block">
                  <div class="copy-head">
                    <span>Body (JSON)</span
                    ><button nz-button nzSize="small" (click)="copy(g.body)">{{ i18n.t('Sao chép') }}</button>
                  </div>
                  <pre class="out mono">{{ g.body }}</pre>
                </div>
                <div class="copy-block">
                  <div class="copy-head">
                    <span>{{ i18n.t('curl tương đương') }}</span
                    ><button nz-button nzSize="small" (click)="copy(g.curl)">{{ i18n.t('Sao chép') }}</button>
                  </div>
                  <pre class="out mono">{{ g.curl }}</pre>
                </div>
                <div class="copy-block">
                  <div class="copy-head"><span>{{ i18n.t('Cấu trúc JSON trả về') }}</span></div>
                  <pre class="out mono">{{ g.sampleBody }}</pre>
                </div>
                @if (g.decryptNode; as node) {
                  <div class="copy-block">
                    <div class="copy-head">
                      <span>{{ i18n.t('Giải mã phản hồi (Node.js)') }}</span
                      ><button nz-button nzSize="small" (click)="copy(node)">{{ i18n.t('Sao chép') }}</button>
                    </div>
                    <pre class="out mono">{{ node }}</pre>
                  </div>
                  <div class="copy-block">
                    <div class="copy-head">
                      <span>{{ i18n.t('Giải mã phản hồi (Python)') }}</span
                      ><button nz-button nzSize="small" (click)="copy(g.decryptPython!)">
                        {{ i18n.t('Sao chép') }}
                      </button>
                    </div>
                    <pre class="out mono">{{ g.decryptPython }}</pre>
                  </div>
                }
              }
            </div>
          </nz-tab>
        </nz-tabs>
      </ng-container>

      <ng-template #footerTpl>
        <div class="m-footer">
          <span class="muted">{{
            canSave() ? 'Sẵn sàng lưu.' : 'Cần mã API hợp lệ và SQL SELECT/WITH.'
          }}</span>
          <div class="actions">
            <button
              nz-button
              [disabled]="busy() || !sqlOk() || sqlData().trim() === ''"
              (click)="tab.set(1); test()"
            >
              {{ i18n.t('Chạy thử') }}
            </button>
            <button nz-button nzType="primary" [disabled]="busy() || !canSave()" (click)="save()">
              {{ savedId() ? 'Lưu thay đổi' : 'Tạo API' }}
            </button>
            <button nz-button (click)="editing.set(false)">{{ i18n.t('Đóng') }}</button>
          </div>
        </div>
      </ng-template>
    </nz-modal>
  `,
})
export class ApiBuilderComponent {
  protected readonly i18n = inject(XnkI18n);
  readonly endpoints = input.required<readonly CommonApiEndpoint[]>();
  /** Danh sách client (khóa mã hóa) để chọn mã hóa phản hồi. */
  readonly clients = input<readonly CommonApiClient[]>([]);
  readonly changed = output<void>();

  private readonly api = inject(COMMON_API_ADMIN_API);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);

  readonly customs = computed(() => this.endpoints().filter((e) => e.custom));

  readonly editing = signal(false);
  readonly isNew = signal(true);
  readonly busy = signal(false);
  readonly code = signal('');
  readonly description = signal('');
  readonly rate = signal(60);
  readonly sqlData = signal('');
  readonly sqlCount = signal('');
  readonly sample = signal<Record<string, string>>({});
  readonly result = signal<CommonApiTestResult | null>(null);
  readonly tables = signal<CommonApiTable[]>([]);
  readonly pickedTable = signal<string | null>(null);
  readonly picked = computed(
    () => this.tables().find((t) => `${t.schema}.${t.table}` === this.pickedTable()) ?? null,
  );
  readonly testError = signal<string | null>(null);

  readonly paramNames = computed(() => sqlParamNames(this.sqlData(), this.sqlCount()));
  readonly sqlOk = computed(
    () =>
      isSelectSql(this.sqlData()) &&
      (this.sqlCount().trim() === '' || isSelectSql(this.sqlCount())),
  );
  readonly canSave = computed(
    () => this.sqlOk() && isValidApiCode(this.code()) && this.sqlData().trim() !== '',
  );
  readonly tab = signal(0);
  readonly view = signal<'table' | 'json'>('table');
  readonly resultColumns = computed(() => Object.keys(this.result()?.data[0] ?? {}));
  readonly decryptColumns = signal<string[]>([]);
  /** UUID của cấu hình đã lưu: có thì mới có đường dẫn để gọi. */
  readonly savedId = signal<string | null>(null);
  /** Gợi ý cột giải mã: cột của bảng đang chọn và cột trong kết quả chạy thử. */
  readonly columnSuggestions = computed(() => {
    const names = new Set<string>(this.decryptColumns());
    for (const c of this.picked()?.columns ?? []) names.add(c.name);
    for (const k of Object.keys(this.result()?.data[0] ?? {})) names.add(k);
    return [...names];
  });
  readonly encryptionClientId = signal<string | null>(null);
  readonly accessKey = signal<string | null>(null);
  readonly encryptionClients = computed(() => this.clients().filter((c) => c.hasKey));
  readonly guide = computed(() => {
    const id = this.savedId();
    return id
      ? postmanGuide(
          window.location.origin,
          id,
          this.paramNames(),
          this.sample(),
          this.accessKey(),
          this.encryptionClientId() !== null,
        )
      : null;
  });

  constructor() {
    this.api
      .schema()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.tables.set(rows),
        error: (err: unknown) =>
          this.message.error(commonApiErrorDetail(err) ?? 'Không tải được danh sách bảng.'),
      });
  }

  useTemplate(t: CommonApiTable): void {
    this.sqlData.set(selectTemplate(t));
  }

  /** Chèn tên cột vào cuối SQL hiện tại, ngăn cách bằng dấu phẩy nếu cần. */
  insertText(name: string): void {
    const cur = this.sqlData();
    const sep = cur.trim() === '' || /[\s,(]$/.test(cur) ? '' : ', ';
    this.sqlData.set(cur + sep + name);
  }

  isNum(v: unknown): boolean {
    return typeof v === 'number';
  }

  cell(v: unknown): string {
    if (v === null || v === undefined) return 'null';
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }

  json(value: unknown): string {
    return JSON.stringify(value, null, 2);
  }

  setSample(name: string, value: string): void {
    this.sample.update((s) => ({ ...s, [name]: value }));
  }

  startNew(): void {
    this.isNew.set(true);
    this.code.set('');
    this.description.set('');
    this.rate.set(60);
    this.sqlData.set('');
    this.sqlCount.set('');
    this.decryptColumns.set([]);
    this.encryptionClientId.set(null);
    this.accessKey.set(null);
    this.savedId.set(null);
    this.sample.set({});
    this.reset();
    this.tab.set(0);
    this.editing.set(true);
  }

  edit(e: CommonApiEndpoint): void {
    this.isNew.set(false);
    this.code.set(e.code);
    this.description.set(e.description ?? '');
    this.rate.set(e.rateLimitPerMinute);
    this.sqlData.set(e.sqlData ?? '');
    this.sqlCount.set(e.sqlCount ?? '');
    this.decryptColumns.set([...e.decryptColumns]);
    this.encryptionClientId.set(e.encryptionClientId);
    this.accessKey.set(null);
    this.savedId.set(e.id);
    this.loadAccessKey(e.code);
    this.sample.set({});
    this.reset();
    this.tab.set(0);
    this.editing.set(true);
  }

  test(): void {
    this.reset();
    this.run(
      this.api.testEndpoint({
        sqlData: this.sqlData(),
        sqlCount: this.sqlCount(),
        params: this.sample(),
        decryptColumns: this.decryptColumns(),
      }),
      (r) => this.result.set(r),
      (msg) => this.testError.set(msg),
      'Chạy thử không thành công.',
    );
  }

  save(): void {
    const def = {
      code: this.code().trim(),
      description: this.description().trim(),
      sqlData: this.sqlData(),
      sqlCount: this.sqlCount(),
      rateLimitPerMinute: this.rate(),
      decryptColumns: this.decryptColumns(),
      encryptionClientId: this.encryptionClientId(),
    };
    this.run(
      this.isNew() ? this.api.createEndpoint(def) : this.api.saveEndpoint(def),
      (saved) => {
        this.savedId.set(saved.id);
        this.loadAccessKey(saved.code);
        this.message.success(`Đã lưu API "${def.code}".`);
        this.isNew.set(false);
        this.changed.emit();
      },
      (msg) => this.message.error(msg),
      'Không lưu được API.',
    );
  }

  private loadAccessKey(code: string): void {
    this.api
      .endpointAccessKey(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.accessKey.set(r.accessKey),
        error: () => this.accessKey.set(null),
      });
  }

  viewAccessKey(): void {
    showSecret(
      this.modal,
      this.message,
      `Khóa truy cập của API "${this.code()}"`,
      this.accessKey(),
      'API này chưa có khóa truy cập. Bấm "Tạo lại khóa" để sinh khóa.',
    );
  }

  rotateAccessKey(): void {
    this.modal.confirm({
      nzTitle: `Tạo lại khóa truy cập của "${this.code()}"?`,
      nzContent: 'Khóa cũ hết hiệu lực ngay. Đối tác phải dùng khóa mới trước khi gọi tiếp.',
      nzOkText: 'Tạo lại',
      nzCancelText: 'Hủy',
      nzOnOk: () =>
        this.run(
          this.api.rotateAccessKey(this.code()),
          (r) => {
            this.accessKey.set(r.accessKey);
            this.message.success('Đã tạo khóa truy cập mới.');
            this.changed.emit();
          },
          (msg) => this.message.error(msg),
          'Không tạo được khóa.',
        ),
    });
  }

  remove(e: CommonApiEndpoint): void {
    this.modal.confirm({
      nzTitle: `Xóa API "${e.code}"?`,
      nzContent: 'Đối tác đang gọi API này sẽ nhận lỗi 404. Không thể hoàn tác.',
      nzOkText: 'Xóa',
      nzOkDanger: true,
      nzCancelText: 'Hủy',
      nzOnOk: () =>
        this.run(
          this.api.deleteEndpoint(e.code),
          () => {
            this.message.success(`Đã xóa API "${e.code}".`);
            if (this.code() === e.code) this.editing.set(false);
            this.changed.emit();
          },
          (msg) => this.message.error(msg),
          'Không xóa được API.',
        ),
    });
  }

  copy(text: string): void {
    void navigator.clipboard.writeText(text).then(
      () => this.message.success('Đã sao chép.'),
      () => this.message.error('Không sao chép được, hãy chọn và sao chép thủ công.'),
    );
  }

  private reset(): void {
    this.result.set(null);
    this.testError.set(null);
  }

  private run<T>(
    call: import('rxjs').Observable<T>,
    onOk: (r: T) => void,
    onError: (msg: string) => void,
    fallback: string,
  ): void {
    this.busy.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        this.busy.set(false);
        onOk(r);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        onError(commonApiErrorDetail(err) ?? fallback);
      },
    });
  }
}
