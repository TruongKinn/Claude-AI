import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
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
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TopbarComponent } from 'shared-ui';
import { ApiBuilderComponent } from './api-builder.component';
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
  .muted { color: var(--xnk-text-muted, #6b7280); }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; }
  .row { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; margin: 16px 0; }
  .row > * { min-width: 180px; }
  .hint { color: var(--xnk-text-muted, #6b7280); font-size: 13px; margin: 8px 0 16px; }
  .key { display: block; word-break: break-all; margin-top: 8px; padding: 8px 10px; border-radius: 6px; background: rgba(0,0,0,0.04); }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .section-title { margin: 24px 0 8px; font-size: 16px; font-weight: 600; }
  .alert-gap { margin-bottom: 16px; }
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
    NzTagModule,
  ],
  providers: [{ provide: COMMON_API_ADMIN_API, useClass: HttpCommonApiAdminApi }],
  styles: [LIST_PAGE_STYLES, COMMON_API_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Quản trị', 'API common']" />

    <h1 class="page-title">API common</h1>
    <p class="sub">Đối tác gọi API bằng x-api-key hoặc Basic (tên người dùng là mã client, mật khẩu là khóa). Mỗi lần gọi đều được ghi nhật ký.</p>

    @if (loadError(); as e) {
      <nz-alert class="alert-gap" nzType="error" nzShowIcon [nzMessage]="e" />
    }

    @if (lastKey(); as k) {
      <nz-alert class="alert-gap" nzType="warning" nzShowIcon nzCloseable [nzMessage]="'Khóa mới của ' + k.client.code" [nzDescription]="keyTpl" (nzOnClose)="lastKey.set(null)" />
    }
    <ng-template #keyTpl>
      <div>Sao chép và gửi cho đối tác ngay. Khóa không hiển thị lại sau khi rời trang.</div>
      <code class="key">{{ lastKey()?.apiKey }}</code>
    </ng-template>

    <nz-tabs [nzSelectedIndex]="tabIndex()" (nzSelectedIndexChange)="tabIndex.set($event)">
      <nz-tab nzTitle="Client và khóa">
        <div class="row">
          <input nz-input name="newCode" maxlength="64" placeholder="Mã client, vd: doi-tac-abc" [ngModel]="newCode()" (ngModelChange)="newCode.set($event)" />
          <input nz-input name="newName" maxlength="255" placeholder="Tên đối tác" [ngModel]="newName()" (ngModelChange)="newName.set($event)" />
          <button nz-button nzType="primary" [disabled]="busy() || !canCreate()" (click)="createClient()">Tạo client</button>
        </div>
        <p class="hint">Mã client gồm chữ thường, số và dấu gạch ngang, từ 3 đến 64 ký tự.</p>

        <nz-table [nzData]="clients()" [nzShowPagination]="false" nzSize="middle" nzBordered>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên</th>
              <th>Trạng thái</th>
              <th>Khóa xoay lần cuối</th>
              <th nzWidth="220px">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (c of clients(); track c.id) {
              <tr>
                <td class="mono">{{ c.code }}</td>
                <td>{{ c.name }}</td>
                <td><nz-tag [nzColor]="c.enabled ? 'green' : 'default'">{{ c.enabled ? 'Đang bật' : 'Đã tắt' }}</nz-tag></td>
                <td>{{ c.rotatedAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>
                  <div class="actions">
                    <button nz-button nzSize="small" [disabled]="busy()" (click)="toggleClient(c)">{{ c.enabled ? 'Tắt' : 'Bật' }}</button>
                    <button nz-button nzSize="small" [disabled]="busy()" (click)="requestRotate(c)">Xoay khóa</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab nzTitle="Cấu hình API (SQL)">
        <xnk-api-builder [endpoints]="endpoints()" (changed)="loadEndpoints()" />
      </nz-tab>

      <nz-tab nzTitle="API và giới hạn">
        <p class="hint">Chỉ những API trong danh sách này mới mở ra ngoài. Giới hạn tốc độ tính theo từng client và từng API, mỗi 60 giây.</p>
        <nz-table [nzData]="endpoints()" [nzShowPagination]="false" nzSize="middle" nzBordered>
          <thead>
            <tr>
              <th>API</th>
              <th>Đường dẫn</th>
              <th>Mô tả</th>
              <th nzWidth="110px">Bật</th>
              <th nzWidth="260px">Giới hạn / phút</th>
            </tr>
          </thead>
          <tbody>
            @for (e of endpoints(); track e.code) {
              <tr>
                <td class="mono">{{ e.code }}</td>
                <td class="mono">{{ e.method }} {{ e.path }}</td>
                <td>{{ e.description }}</td>
                <td><nz-switch [ngModel]="e.enabled" [nzDisabled]="busy()" (ngModelChange)="toggleEndpoint(e)" [attr.aria-label]="'Bật ' + e.code" /></td>
                <td>
                  <div class="actions">
                    <nz-input-number [ngModel]="rateDraft(e)" (ngModelChange)="setRateDraft(e.code, $event)" [nzMin]="1" [nzMax]="10000" [nzStep]="10" [nzPrecision]="0" name="rate-{{ e.code }}" />
                    <button nz-button nzSize="small" [disabled]="busy() || !rateChanged(e)" (click)="saveRate(e)">Lưu</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab nzTitle="Nhật ký">
        <div class="section-title">Tổng hợp theo API</div>
        <nz-table [nzData]="summary()" [nzShowPagination]="false" nzSize="middle" nzBordered>
          <thead>
            <tr>
              <th>API</th>
              <th>Số lần gọi</th>
              <th>Không thành công</th>
              <th>Gọi gần nhất</th>
              <th nzWidth="220px">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (s of summary(); track s.apiCode) {
              <tr>
                <td class="mono">{{ s.apiCode }}</td>
                <td>{{ s.total }}</td>
                <td>{{ s.failed }}</td>
                <td>{{ s.lastCalledAt ? (s.lastCalledAt | date: 'dd/MM/yyyy HH:mm:ss') : '—' }}</td>
                <td>
                  <div class="actions">
                    <button nz-button nzSize="small" (click)="filterApi(s.apiCode)">Xem</button>
                    <button nz-button nzSize="small" nzDanger [disabled]="busy()" (click)="requestPurge(s)">Xóa nhật ký</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="section-title">Nhật ký gọi API</div>
        <div class="row">
          <nz-select [ngModel]="fApi()" (ngModelChange)="fApi.set($event)" name="fApi" style="min-width: 200px">
            <nz-option nzValue="" nzLabel="Tất cả API" />
            @for (e of endpoints(); track e.code) {
              <nz-option [nzValue]="e.code" [nzLabel]="e.code" />
            }
          </nz-select>
          <input nz-input name="fClient" maxlength="64" placeholder="Mã client" [ngModel]="fClient()" (ngModelChange)="fClient.set($event)" />
          <nz-select [ngModel]="fOutcome()" (ngModelChange)="fOutcome.set($event)" name="fOutcome" style="min-width: 200px">
            @for (o of outcomes; track o.value) {
              <nz-option [nzValue]="o.value" [nzLabel]="o.label" />
            }
          </nz-select>
          <button nz-button nzType="primary" [disabled]="busy()" (click)="loadLogs()">Tìm</button>
        </div>

        <nz-table [nzData]="logs()" [nzShowPagination]="false" nzSize="small" nzBordered [nzScroll]="{ x: '1000px' }">
          <thead>
            <tr>
              <th nzWidth="160px">Thời điểm</th>
              <th>API</th>
              <th>Client</th>
              <th>Yêu cầu</th>
              <th>HTTP</th>
              <th>Kết quả</th>
              <th>ms</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            @for (l of logs(); track l.id) {
              <tr>
                <td>{{ l.occurredAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                <td class="mono">{{ l.apiCode ?? '—' }}</td>
                <td class="mono">{{ l.clientCode ?? '—' }}</td>
                <td class="mono">{{ callLabel(l) }}</td>
                <td>{{ l.status }}</td>
                <td><nz-tag [nzColor]="colorOf(l.outcome)">{{ outcomeText(l.outcome) }}</nz-tag></td>
                <td>{{ l.durationMs }}</td>
                <td class="mono">{{ l.remoteIp ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>
  `,
})
export class CommonApiAdminPageComponent implements OnInit {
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
  readonly lastKey = signal<CreatedCommonApiClient | null>(null);

  readonly newCode = signal('');
  readonly newName = signal('');
  readonly fApi = signal('');
  readonly fClient = signal('');
  readonly fOutcome = signal('');

  private readonly rateDrafts = new Map<string, number>();

  readonly colorOf = (outcome: string): string => {
    const tone = outcomeTone(outcome);
    return tone === 'ok' ? 'green' : tone === 'warn' ? 'orange' : 'red';
  };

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
        this.message.success(`Đã tạo client "${code}".`);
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
            this.message.success(`Đã xoay khóa của "${client.code}".`);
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
        error: (err: unknown) => this.message.error(commonApiErrorDetail(err) ?? 'Không tải được nhật ký.'),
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
