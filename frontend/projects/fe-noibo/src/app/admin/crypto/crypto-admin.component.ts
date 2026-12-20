import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TopbarComponent, XnkI18n } from 'shared-ui';
import type { Observable } from 'rxjs';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { CRYPTO_ADMIN_API, HttpCryptoAdminApi } from './crypto.api';
import type { CryptoAdminApi } from './crypto.api';
import type { CryptoFieldStatus, CryptoKeyMeta, CryptoService } from './crypto.logic';
import {
  CRYPTO_SERVICES,
  cryptoErrorDetail,
  encryptedPercent,
  fieldTotals,
  hasPlaintext,
  keyStatusLabel,
  keyStorageLabel,
  rotateConfirmText,
  totalPlaintext,
} from './crypto.logic';

const CRYPTO_STYLES = `
  .muted { color: var(--xnk-text-muted, #6b7280); }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; }
  .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
  .head .sub { margin-bottom: 0; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 16px; align-items: start; }
  .card { background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: 8px; display: flex; flex-direction: column; }
  .card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--xnk-rule); }
  .card-title { font-weight: 600; font-size: 15px; }
  .card-body { padding: 14px 16px; display: grid; gap: 14px; }
  .card-error { padding: 20px 16px; display: grid; gap: 4px; }
  .block-label { font-size: 12px; color: var(--xnk-text-muted, #6b7280); text-transform: uppercase; letter-spacing: .04em; margin-bottom: 6px; }
  .key-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 2px 0; }
  .summary { display: grid; gap: 6px; }
  .summary-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .summary-num { font-size: 22px; font-weight: 600; line-height: 1.1; }
  .fields { max-height: 260px; overflow-y: auto; border: 1px solid var(--xnk-rule); border-radius: 6px; }
  .table-name { padding: 6px 10px; background: color-mix(in srgb, var(--xnk-rule) 35%, transparent); font-size: 12px; font-weight: 600; }
  .field-row { display: grid; grid-template-columns: minmax(0, 1fr) 100px 52px; align-items: center; gap: 10px; padding: 4px 10px; }
  .field-row .mono { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .field-row .count { text-align: right; }
  .test { margin-top: 24px; }
  .test-body { padding: 16px; display: grid; gap: 16px; }
  .test-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
  .field { display: grid; gap: 6px; }
  .field > .lbl { font-weight: 500; font-size: 13px; }
  .actions { display: flex; gap: 8px; }
  .result { word-break: break-all; padding: 10px 12px; border-radius: 6px; background: color-mix(in srgb, var(--xnk-rule) 35%, transparent); }
`;

interface ServiceView {
  readonly service: CryptoService;
  readonly keys: CryptoKeyMeta[] | null;
  readonly fields: CryptoFieldStatus[] | null;
}

interface TableGroup {
  readonly table: string;
  readonly fields: CryptoFieldStatus[];
}

/**
 * Mã hóa dữ liệu tiền (quản trị): khóa của từng service, tiến độ mã hóa từng cột, xoay khóa, và thử mã hóa/giải mã.
 * Không bao giờ hiển thị vật liệu khóa. Route chỉ cho user:manage.
 */
@Component({
  selector: 'xnk-crypto-admin-page',
  imports: [
    NgbTooltip,
    FormsModule,
    TopbarComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzProgressModule,
    NzRadioModule,
    NzSkeletonModule,
    NzTagModule,
  ],
  providers: [{ provide: CRYPTO_ADMIN_API, useClass: HttpCryptoAdminApi }],
  styles: [LIST_PAGE_STYLES, CRYPTO_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Quản trị', 'Mã hóa dữ liệu']" />

    <div class="head">
      <div>
        <h1 class="page-title">{{ i18n.t('Mã hóa dữ liệu tiền') }}</h1>
        <p class="sub">{{ i18n.t('Số tiền, tỷ giá, thuế suất và ngưỡng được mã hóa AES-256-GCM trước khi ghi xuống DB. Mỗi service có khóa riêng trong schema của mình.') }}</p>
      </div>
      <button nz-button (click)="reload()" [disabled]="loading() || busy()">{{ i18n.t('Tải lại') }}</button>
    </div>

    @if (loadError()) {
      <nz-alert class="alert" nzType="warning" nzShowIcon nzMessage="Một số service không trả lời"
        nzDescription="Service chưa chạy hoặc đang lỗi nên không đọc được. Bấm Tải lại sau khi service đã sẵn sàng." />
    }

    <div class="cards" [style.margin-top.px]="loadError() ? 16 : 0">
      @for (row of rows(); track row.service.code) {
        <section class="card">
          <div class="card-head">
            <div>
              <div class="card-title">{{ row.service.label }}</div>
              <div class="muted mono">{{ row.service.code }}</div>
            </div>
            <button nz-button nzType="primary" [disabled]="busy() || row.keys === null" (click)="requestRotate(row.service)">{{ i18n.t('Xoay khóa') }}</button>
          </div>

          @if (row.keys === null || row.fields === null) {
            <div class="card-error">
              <nz-tag nzColor="warning" style="width: fit-content">{{ i18n.t('Không đọc được') }}</nz-tag>
              <span class="muted">Service {{ row.service.code }} chưa phản hồi.</span>
            </div>
          } @else {
            <div class="card-body">
              <div>
                <div class="block-label">{{ i18n.t('Khóa') }}</div>
                @for (k of row.keys; track k.version) {
                  <div class="key-line">
                    <nz-tag [nzColor]="k.status === 'ACTIVE' ? 'green' : 'default'">v{{ k.version }} · {{ keyStatus(k) }}</nz-tag>
                    <span class="muted">{{ keyStorage(k) }}</span>
                  </div>
                }
              </div>

              <div class="summary">
                <div class="block-label" style="margin-bottom: 0">{{ i18n.t('Tiến độ mã hóa') }}</div>
                <div class="summary-top">
                  <span class="summary-num">{{ totals(row).encrypted }}<span class="muted" style="font-size: 14px; font-weight: 400"> / {{ totals(row).withValue }} giá trị</span></span>
                  @if (plainTotal(row) > 0) {
                    <nz-tag nzColor="warning">Còn {{ plainTotal(row) }} bản rõ</nz-tag>
                  } @else {
                    <nz-tag nzColor="green">{{ i18n.t('Đã mã hóa đủ') }}</nz-tag>
                  }
                </div>
                <nz-progress [nzPercent]="rowPct(row)" [nzStatus]="plainTotal(row) > 0 ? 'exception' : 'success'" [nzShowInfo]="false" nzSize="small" />
                @if (plainTotal(row) > 0) {
                  <span class="muted">{{ i18n.t('Bản rõ sẽ được mã hóa khi xoay khóa hoặc khi service khởi động lại.') }}</span>
                }
              </div>

              <div>
                <div class="block-label">Cột tiền ({{ row.fields.length }})</div>
                @if (row.fields.length === 0) {
                  <span class="muted">{{ i18n.t('Service này không có cột tiền.') }}</span>
                } @else {
                  <div class="fields">
                    @for (g of groups(row); track g.table) {
                      <div class="table-name mono">{{ g.table }}</div>
                      @for (f of g.fields; track f.column) {
                        <div class="field-row">
                          <span class="mono" [ngbTooltip]="f.table + '.' + f.column">{{ f.column }}</span>
                          @if (f.withValue === 0) {
                            <span class="muted">{{ i18n.t('trống') }}</span>
                          } @else {
                            <nz-progress [nzPercent]="pct(f)" [nzStatus]="hasPlain(f) ? 'exception' : 'success'" [nzShowInfo]="false" nzSize="small" />
                          }
                          <span class="muted count">{{ f.encrypted }}/{{ f.withValue }}</span>
                        </div>
                      }
                    }
                  </div>
                }
              </div>
            </div>
          }
        </section>
      } @empty {
        @if (loading()) {
          <section class="card"><div class="card-body"><nz-skeleton [nzActive]="true" /></div></section>
        }
      }
    </div>

    <section class="card test">
      <div class="card-head">
        <div>
          <div class="card-title">{{ i18n.t('Thử mã hóa và giải mã') }}</div>
          <div class="muted">{{ i18n.t('Kiểm tra khóa của một service. Nội dung nhập không được ghi lại; kết quả chỉ hiển thị trên màn hình này.') }}</div>
        </div>
      </div>
      <div class="test-body">
        <div class="field">
          <span class="lbl">Service</span>
          <nz-radio-group [ngModel]="testService()" (ngModelChange)="testService.set($event)" name="testService" nzButtonStyle="solid">
            @for (s of services; track s.code) {
              <label nz-radio-button [nzValue]="s.code">{{ s.label }}</label>
            }
          </nz-radio-group>
        </div>
        <div class="test-cols">
          <div class="field">
            <label class="lbl" for="crypto-plain">{{ i18n.t('Nội dung cần mã hóa') }}</label>
            <textarea id="crypto-plain" nz-input rows="3" maxlength="4000" [ngModel]="plain()" (ngModelChange)="plain.set($event)" name="plain"></textarea>
          </div>
          <div class="field">
            <label class="lbl" for="crypto-cipher">{{ i18n.t('Chuỗi đã mã hóa (enc:v1:…)') }}</label>
            <textarea id="crypto-cipher" nz-input rows="3" maxlength="8000" [ngModel]="cipher()" (ngModelChange)="cipher.set($event)" name="cipher"></textarea>
          </div>
        </div>
        <div class="actions">
          <button nz-button nzType="primary" [disabled]="busy() || plain().trim() === ''" (click)="encryptTest()">{{ i18n.t('Mã hóa') }}</button>
          <button nz-button [disabled]="busy() || cipher().trim() === ''" (click)="decryptTest()">{{ i18n.t('Giải mã') }}</button>
        </div>
        @if (testResult(); as r) {
          <div class="result mono">{{ r }}</div>
        }
        @if (testError(); as e) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="e" />
        }
      </div>
    </section>
  `,
})
export class CryptoAdminPageComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api: CryptoAdminApi = inject(CRYPTO_ADMIN_API);
  private readonly modal = inject(NzModalService);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly services = CRYPTO_SERVICES;
  readonly rows = signal<ServiceView[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly busy = signal(false);

  readonly testService = signal<string>(CRYPTO_SERVICES[0].code);
  readonly plain = signal('');
  readonly cipher = signal('');
  readonly testResult = signal<string | null>(null);
  readonly testError = signal<string | null>(null);

  readonly keyStatus = (k: CryptoKeyMeta): string => keyStatusLabel(k.status);
  readonly keyStorage = (k: CryptoKeyMeta): string => keyStorageLabel(k.storage);
  readonly pct = (f: CryptoFieldStatus): number => encryptedPercent(f);
  readonly hasPlain = (f: CryptoFieldStatus): boolean => hasPlaintext(f);
  readonly plainTotal = (row: ServiceView): number => totalPlaintext(row.fields ?? []);
  readonly totals = (row: ServiceView): { encrypted: number; withValue: number } => fieldTotals(row.fields ?? []);
  readonly rowPct = (row: ServiceView): number => {
    const t = fieldTotals(row.fields ?? []);
    return t.withValue === 0 ? 100 : Math.floor((t.encrypted * 100) / t.withValue);
  };
  readonly groups = (row: ServiceView): TableGroup[] => {
    const byTable = new Map<string, CryptoFieldStatus[]>();
    for (const f of row.fields ?? []) {
      byTable.set(f.table, [...(byTable.get(f.table) ?? []), f]);
    }
    return [...byTable].map(([table, fields]) => ({ table, fields }));
  };

  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.load();
  }

  requestRotate(service: CryptoService): void {
    const text = rotateConfirmText();
    this.modal.confirm({
      nzTitle: `${text.title} (${service.label})`,
      nzContent: text.content,
      nzOkText: 'Xoay khóa',
      nzCancelText: 'Hủy',
      nzOnOk: () => this.rotate(service),
    });
  }

  encryptTest(): void {
    this.runTest(() => this.api.encrypt(this.baseOf(), this.plain()), (r) => {
      this.cipher.set(r.cipher);
      this.testResult.set(`Khóa phiên bản ${r.keyVersion}: ${r.cipher}`);
    });
  }

  decryptTest(): void {
    this.runTest(() => this.api.decrypt(this.baseOf(), this.cipher().trim()), (r) => {
      this.testResult.set(`Nội dung giải mã: ${r.plain}`);
    });
  }

  private load(): void {
    this.loading.set(true);
    const calls = CRYPTO_SERVICES.map((service) =>
      forkJoin({
        keys: this.api.keys(service.base).pipe(catchError(() => of(null))),
        fields: this.api.fields(service.base).pipe(catchError(() => of(null))),
      }).pipe(map(({ keys, fields }) => ({ service, keys, fields }) as ServiceView)),
    );
    forkJoin(calls)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((views) => {
        this.rows.set(views);
        this.loadError.set(views.some((v) => v.keys === null || v.fields === null));
        this.loading.set(false);
      });
  }

  private rotate(service: CryptoService): void {
    this.busy.set(true);
    this.api
      .rotate(service.base)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          const converted = r.reencrypted.reduce((sum, x) => sum + x.converted, 0);
          this.message.success(
            `${service.label}: đã chuyển sang khóa phiên bản ${r.activeVersion}, mã hóa lại ${converted} giá trị.`,
          );
          this.load();
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.message.error(cryptoErrorDetail(err) ?? `${service.label}: không xoay được khóa. Thử lại sau.`);
        },
      });
  }

  private baseOf(): string {
    const code = this.testService();
    return CRYPTO_SERVICES.find((s) => s.code === code)?.base ?? CRYPTO_SERVICES[0].base;
  }

  private runTest<T>(call: () => Observable<T>, onOk: (r: T) => void): void {
    this.testError.set(null);
    this.testResult.set(null);
    this.busy.set(true);
    call()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          onOk(r);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.testError.set(cryptoErrorDetail(err) ?? 'Thao tác thất bại. Thử lại sau.');
        },
      });
  }
}
