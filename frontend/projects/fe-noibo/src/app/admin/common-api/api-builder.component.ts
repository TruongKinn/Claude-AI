import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { COMMON_API_ADMIN_API } from './common-api.api';
import type { CommonApiEndpoint, CommonApiTable, CommonApiTestResult } from './common-api.logic';
import { commonApiErrorDetail, isSelectSql, isValidApiCode, postmanGuide, selectTemplate, sqlParamNames } from './common-api.logic';

const STYLES = `
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; }
  .hint { color: var(--xnk-text-muted, #6b7280); font-size: 13px; margin: 6px 0 12px; }
  .section-title { margin: 24px 0 8px; font-size: 16px; font-weight: 600; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .grid { display: grid; grid-template-columns: 1fr 1fr 160px; gap: 12px; margin-bottom: 12px; }
  .field label { display: block; font-weight: 500; margin-bottom: 4px; }
  textarea.sql { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; min-height: 150px; }
  textarea.count { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; min-height: 70px; }
  pre.out { margin: 8px 0; padding: 12px; border-radius: 6px; background: rgba(0,0,0,0.05); max-height: 360px; overflow: auto; font-size: 12.5px; }
  .params { display: flex; gap: 12px; flex-wrap: wrap; margin: 8px 0 12px; }
  .params > div { min-width: 200px; }
  .card { border: 1px solid rgba(0,0,0,0.1); border-radius: 8px; padding: 16px; margin-top: 16px; }
`;

/**
 * Cấu hình API động: đặt mã, SQL dữ liệu, SQL count và tham số; chạy thử xem JSON trả ra; xem cách gọi bằng
 * Postman/curl. SQL chỉ nhận SELECT/WITH, tham số viết dạng :ten, hệ thống tự cấp :page và :size.
 */
@Component({
  selector: 'xnk-api-builder',
  imports: [FormsModule, NzSelectModule, NzButtonModule, NzInputModule, NzInputNumberModule, NzModalModule, NzTableModule, NzTagModule],
  styles: [STYLES],
  template: `
    <p class="hint">
      Mọi API động đều gọi bằng <b>POST</b> tới <code>/api/common/v1/&#123;uuid&#125;</code>; UUID của cấu hình là khóa của API. Điều kiện tìm kiếm nằm
      trong body JSON <code>&#123; "page": 0, "size": 50, "params": &#123; ... &#125; &#125;</code> và trả về <code>&#123; data, page, size, total &#125;</code>.
      Viết tham số là <code>:ten</code>; tham số không gửi lên sẽ là null nên lọc tùy chọn viết dạng
      <code>(:status::text IS NULL OR status = :status)</code>, tìm gần đúng <code>name ILIKE :q</code> (gửi <code>"%abc%"</code>), khoảng ngày
      <code>created_at BETWEEN :from::timestamptz AND :to::timestamptz</code>.
    </p>

    <div class="actions">
      <button nz-button nzType="primary" (click)="startNew()">Thêm API</button>
    </div>

    <nz-table [nzData]="customs()" [nzShowPagination]="false" nzSize="middle" nzBordered style="margin-top: 12px">
      <thead>
        <tr>
          <th>Mã API</th>
          <th>UUID (khóa gọi)</th>
          <th>Tham số</th>
          <th>Mô tả</th>
          <th nzWidth="90px">Trạng thái</th>
          <th nzWidth="230px">Thao tác</th>
        </tr>
      </thead>
      <tbody>
        @for (e of customs(); track e.code) {
          <tr>
            <td class="mono">{{ e.code }}</td>
            <td class="mono">{{ e.id }}</td>
            <td class="mono">{{ e.params.join(', ') || '—' }}</td>
            <td>{{ e.description }}</td>
            <td><nz-tag [nzColor]="e.enabled ? 'green' : 'default'">{{ e.enabled ? 'Bật' : 'Tắt' }}</nz-tag></td>
            <td>
              <div class="actions">
                <button nz-button nzSize="small" (click)="edit(e)">Sửa</button>
                <button nz-button nzSize="small" nzDanger [disabled]="busy()" (click)="remove(e)">Xóa</button>
              </div>
            </td>
          </tr>
        } @empty {
          <tr><td colspan="6" class="hint">Chưa có API động nào. Bấm "Thêm API" để tạo.</td></tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="editing()"
      [nzTitle]="isNew() ? 'Thêm API' : 'Sửa API ' + code()"
      [nzFooter]="null"
      [nzWidth]="960"
      [nzMaskClosable]="false"
      [nzCentered]="true"
      [nzBodyStyle]="{ 'max-height': '75vh', 'overflow-y': 'auto' }"
      (nzOnCancel)="editing.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="grid">
          <div class="field">
            <label for="b-code">Mã API (nằm trong URL)</label>
            <input nz-input id="b-code" maxlength="64" placeholder="vd: danh-sach-lo-hang" [disabled]="!isNew()" [ngModel]="code()" (ngModelChange)="code.set($event)" />
          </div>
          <div class="field">
            <label for="b-desc">Mô tả</label>
            <input nz-input id="b-desc" maxlength="500" [ngModel]="description()" (ngModelChange)="description.set($event)" />
          </div>
          <div class="field">
            <label for="b-rate">Giới hạn / phút</label>
            <nz-input-number id="b-rate" [nzMin]="1" [nzMax]="10000" [nzPrecision]="0" [disabled]="!isNew()" [ngModel]="rate()" (ngModelChange)="rate.set($event ?? 60)" />
          </div>
        </div>

        <div class="field">
          <label>Chọn nhanh bảng và cột</label>
          <nz-select nzShowSearch nzAllowClear nzPlaceHolder="Gõ để tìm bảng, vd: logistics.shipment" style="width: 100%"
            [ngModel]="pickedTable()" (ngModelChange)="pickedTable.set($event)" name="pickTable">
            @for (t of tables(); track t.schema + '.' + t.table) {
              <nz-option [nzValue]="t.schema + '.' + t.table" [nzLabel]="t.schema + '.' + t.table" />
            }
          </nz-select>
          @if (picked(); as t) {
            <div class="hint">Bấm một cột để chèn vào SQL, hoặc chèn cả câu SELECT mẫu.</div>
            <div class="actions" style="margin-bottom: 8px">
              <button nz-button nzSize="small" nzType="primary" (click)="useTemplate(t)">Chèn SELECT mẫu</button>
              @for (c of t.columns; track c.name) {
                <nz-tag class="mono" style="cursor: pointer" [title]="c.type" (click)="insertText(c.name)">{{ c.name }} <span class="hint">{{ c.type }}</span></nz-tag>
              }
            </div>
          }
        </div>
        <div class="field" style="margin-top: 12px">
          <label>Cột cần giải mã</label>
          <nz-select nzMode="tags" nzAllowClear style="width: 100%" nzPlaceHolder="Gõ tên cột (theo tên trong SELECT, vd: amount) rồi Enter"
            [ngModel]="decryptColumns()" (ngModelChange)="decryptColumns.set($event ?? [])" name="decryptColumns">
            @for (c of columnSuggestions(); track c) {
              <nz-option [nzValue]="c" [nzLabel]="c" />
            }
          </nz-select>
          <div class="hint">Giá trị mã hóa dạng <code>enc:v1:...</code> ở các cột này được giải mã trước khi trả JSON (số tiền trả về là số). Cột không khai báo giữ nguyên bản mã hóa.</div>
        </div>
        <div class="field">
          <label for="b-sql">SQL dữ liệu</label>
          <textarea nz-input class="sql" id="b-sql" spellcheck="false" placeholder="SELECT id, code, status FROM logistics.shipment WHERE status = :status ORDER BY created_at DESC" [ngModel]="sqlData()" (ngModelChange)="sqlData.set($event)"></textarea>
        </div>
        <div class="field" style="margin-top: 12px">
          <label for="b-count">SQL count (không bắt buộc)</label>
          <textarea nz-input class="count" id="b-count" spellcheck="false" placeholder="Để trống để tự đếm: SELECT count(*) FROM (SQL dữ liệu). Hoặc viết riêng: SELECT count(*) FROM logistics.shipment WHERE status = :status" [ngModel]="sqlCount()" (ngModelChange)="sqlCount.set($event)"></textarea>
          <div class="hint">Câu count dùng chung tham số với SQL dữ liệu và phải trả đúng một số.</div>
        </div>

        @if (paramNames().length > 0) {
          <div class="section-title">Giá trị tham số để chạy thử</div>
          <div class="params">
            @for (p of paramNames(); track p) {
              <div>
                <label class="mono" [attr.for]="'tp-' + p">{{ p }}</label>
                <input nz-input [id]="'tp-' + p" [ngModel]="sample()[p] ?? ''" (ngModelChange)="setSample(p, $event)" />
              </div>
            }
          </div>
        }

        <div class="actions">
          <button nz-button [disabled]="busy() || !sqlOk()" (click)="test()">Chạy thử</button>
          <button nz-button nzType="primary" [disabled]="busy() || !canSave()" (click)="save()">{{ isNew() ? 'Tạo API' : 'Lưu thay đổi' }}</button>
          <button nz-button (click)="editing.set(false)">Đóng</button>
        </div>
        @if (!sqlOk() && sqlData().trim() !== '') {
          <div class="hint" style="color: #cf1322">SQL phải bắt đầu bằng SELECT hoặc WITH và chỉ có một câu lệnh.</div>
        }
        @if (testError(); as err) {
          <div class="hint" style="color: #cf1322">{{ err }}</div>
        }

        @if (result(); as r) {
          <div class="section-title">Kết quả chạy thử (10 dòng đầu, tổng {{ r.total }} dòng)</div>
          @if (r.stillEncrypted?.length) {
            <div class="hint" style="color: #cf1322">Cột còn mã hóa, chưa khai báo giải mã: {{ r.stillEncrypted!.join(', ') }}.</div>
          }
          <pre class="out">{{ json(r) }}</pre>
        }

        @if (guide(); as g) {
          <div class="section-title">Cách gọi bằng Postman</div>
          <div class="hint">Lưu API trước, sau đó dùng khóa của một client ở tab "Client và khóa". Client và API phải đang bật.</div>
          <ol class="hint" style="line-height: 1.8">
            <li>Postman: tạo request, chọn phương thức <b>POST</b>, dán URL bên dưới (UUID là khóa của API này).</li>
            <li>Tab <b>Headers</b>: thêm <code>x-api-key</code> = khóa client. (Hoặc tab Authorization, chọn Basic Auth: Username = mã client, Password = khóa.)</li>
            <li>Tab <b>Body</b>: chọn raw, JSON, dán body bên dưới rồi sửa điều kiện trong <code>params</code>. <code>size</code> tối đa 1000.</li>
            <li>Bấm <b>Send</b>.</li>
          </ol>
          <div class="field">
            <label>URL</label>
            <pre class="out mono">{{ g.url }}</pre>
            <button nz-button nzSize="small" (click)="copy(g.url)">Sao chép URL</button>
          </div>
          <div class="field" style="margin-top: 12px">
            <label>Body (JSON)</label>
            <pre class="out mono">{{ g.body }}</pre>
            <button nz-button nzSize="small" (click)="copy(g.body)">Sao chép body</button>
          </div>
          <div class="field" style="margin-top: 12px">
            <label>curl tương đương</label>
            <pre class="out mono">{{ g.curl }}</pre>
            <button nz-button nzSize="small" (click)="copy(g.curl)">Sao chép curl</button>
          </div>
          <div class="field" style="margin-top: 12px">
            <label>Cấu trúc JSON trả về</label>
            <pre class="out mono">{{ g.sampleBody }}</pre>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class ApiBuilderComponent {
  readonly endpoints = input.required<readonly CommonApiEndpoint[]>();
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
  readonly picked = computed(() => this.tables().find((t) => `${t.schema}.${t.table}` === this.pickedTable()) ?? null);
  readonly testError = signal<string | null>(null);

  readonly paramNames = computed(() => sqlParamNames(this.sqlData(), this.sqlCount()));
  readonly sqlOk = computed(() => isSelectSql(this.sqlData()) && (this.sqlCount().trim() === '' || isSelectSql(this.sqlCount())));
  readonly canSave = computed(() => this.sqlOk() && isValidApiCode(this.code()) && this.sqlData().trim() !== '');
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
  readonly guide = computed(() => {
    const id = this.savedId();
    return id ? postmanGuide(window.location.origin, id, this.paramNames(), this.sample()) : null;
  });

  constructor() {
    this.api
      .schema()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.tables.set(rows),
        error: (err: unknown) => this.message.error(commonApiErrorDetail(err) ?? 'Không tải được danh sách bảng.'),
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
    this.savedId.set(null);
    this.sample.set({});
    this.reset();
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
    this.savedId.set(e.id);
    this.sample.set({});
    this.reset();
    this.editing.set(true);
  }

  test(): void {
    this.reset();
    this.run(
      this.api.testEndpoint({ sqlData: this.sqlData(), sqlCount: this.sqlCount(), params: this.sample(), decryptColumns: this.decryptColumns() }),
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
    };
    this.run(
      this.isNew() ? this.api.createEndpoint(def) : this.api.saveEndpoint(def),
      (saved) => {
        this.savedId.set(saved.id);
        this.message.success(`Đã lưu API "${def.code}".`);
        this.isNew.set(false);
        this.changed.emit();
      },
      (msg) => this.message.error(msg),
      'Không lưu được API.',
    );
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
