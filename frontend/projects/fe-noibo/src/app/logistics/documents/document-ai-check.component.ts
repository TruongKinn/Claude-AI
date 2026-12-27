import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { AccessContextStore, XnkI18n, xnkT } from 'shared-ui';
import { PLATFORM_API, type DocumentCheckItem } from '../../platform/platform.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { DocumentItem } from '../logistics.models';
import {
  aiCheckErrorMessage,
  canRunAiCheck,
  checkResultLabel,
  checkResultTone,
  findingCodeLabel,
  findingSeverityLabel,
  findingSeverityTone,
  supportsAiCheck,
} from './document-ai-check.logic';
import { filesOfCurrentVersion } from './document.logic';

/**
 * AI đọc hóa đơn hoặc phiếu đóng gói rồi so với đơn hàng. Không hiện gì khi tính năng tắt hoặc loại chứng từ không hỗ trợ.
 * Mọi chuỗi trong kết quả đến từ tệp hoặc từ mô hình nên chỉ đưa vào template bằng nội suy văn bản, không innerHTML.
 */
@Component({
  selector: 'xnk-document-ai-check',
  imports: [NzButtonModule, NzTableModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        padding: var(--xnk-space-4) var(--xnk-space-6);
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
      }
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--xnk-space-3);
        margin-bottom: var(--xnk-space-2);
      }
      h2,
      h3 {
        margin: 0;
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      h3 {
        margin: var(--xnk-space-3) 0 var(--xnk-space-2);
        font-size: var(--xnk-text-base);
      }
      .note {
        margin: 0 0 var(--xnk-space-3);
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      .error-text {
        margin: 0 0 var(--xnk-space-3);
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      .scroll {
        overflow-x: auto;
      }
      td {
        white-space: normal;
        overflow-wrap: anywhere;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-1) var(--xnk-space-4);
        margin: var(--xnk-space-3) 0;
      }
      dt {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      summary {
        cursor: pointer;
      }
    `,
  ],
  template: `
    @if (enabled()) {
      <section class="card" aria-labelledby="ai-check-title" data-testid="document-ai-check">
        <div class="head">
          <h2 id="ai-check-title" i18n>{{ i18n.t('AI đối chiếu với đơn hàng') }}</h2>
          @if (canRun()) {
            <button nz-button nzType="default" type="button" [nzLoading]="running()" [disabled]="running()" (click)="confirmRun()" i18n>{{ i18n.t('Đối chiếu bằng AI') }}</button>
          }
        </div>
        <p class="note" i18n>{{ i18n.t('Kết quả chỉ để tham khảo, AI có thể đọc sai. Việc duyệt hay từ chối vẫn do người có quyền quyết định.') }}</p>

        @if (running()) {
          <p class="note" role="status" i18n>{{ i18n.t('AI đang đọc chứng từ, có thể mất tới một phút. Giữ trang này mở.') }}</p>
        }
        @if (error(); as message) {
          <p class="error-text" role="alert">{{ message }}</p>
        }
        @if (historyError()) {
          <p class="error-text" role="alert" i18n>{{ i18n.t('Không tải được các lần đối chiếu trước.') }}</p>
        }

        @if (selected(); as c) {
          <p style="margin: 0">
            <span [class]="'xnk-status xnk-status--' + resultTone(c.result)">{{ resultText(c.result) }}</span>
          </p>
          @if (c.documentVersion !== (document().currentVersion ?? 1)) {
            <p class="error-text" role="status" style="margin-top: 8px" i18n>{{ i18n.t('Kết quả này thuộc phiên bản {n}, không phải phiên bản hiện tại của chứng từ.', { n: c.documentVersion }) }}</p>
          }
          <dl>
            <dt i18n>{{ i18n.t('Thời điểm') }}</dt>
            <dd class="xnk-num">{{ timeText(c.createdAt) }}</dd>
            <dt i18n>{{ i18n.t('Mô hình AI') }}</dt>
            <dd>{{ c.model ? c.provider + ' · ' + c.model : c.provider }}</dd>
            <dt i18n>{{ i18n.t('Số trên chứng từ') }}</dt>
            <dd>{{ c.extractedNumber || '—' }}</dd>
            <dt i18n>{{ i18n.t('Tổng tiền đọc được') }}</dt>
            <dd class="xnk-num">{{ c.extractedTotal || '—' }} {{ c.extractedCurrency }}</dd>
          </dl>

          @if (c.findings.length > 0) {
            <div class="scroll">
              <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead>
                  <tr>
                    <th scope="col" i18n>{{ i18n.t('Mức') }}</th>
                    <th scope="col" i18n>{{ i18n.t('Nội dung') }}</th>
                    <th scope="col" i18n>{{ i18n.t('Theo đơn hàng') }}</th>
                    <th scope="col" i18n>{{ i18n.t('Trên chứng từ') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (f of c.findings; track $index) {
                    <tr>
                      <td><span [class]="'xnk-status xnk-status--' + severityTone(f.severity)">{{ severityText(f.severity) }}</span></td>
                      <td>
                        <strong>{{ codeText(f.code) }}</strong> <span class="muted">{{ f.field }}</span>
                        <div>{{ f.message }}</div>
                      </td>
                      <td class="xnk-num">{{ f.expected || '—' }}</td>
                      <td class="xnk-num">{{ f.actual || '—' }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </div>
          }

          @if (c.lines.length > 0) {
            <details>
              <summary i18n>{{ i18n.t('Dòng hàng AI đọc được ({n})', { n: c.lines.length }) }}</summary>
              <div class="scroll">
                <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                  <thead>
                    <tr>
                      <th scope="col" i18n>{{ i18n.t('Mã hàng') }}</th>
                      <th scope="col" i18n>{{ i18n.t('Tên hàng') }}</th>
                      <th scope="col" i18n>{{ i18n.t('Số lượng') }}</th>
                      <th scope="col" i18n>{{ i18n.t('Đơn giá') }}</th>
                      <th scope="col" i18n>{{ i18n.t('Thành tiền') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (l of c.lines; track $index) {
                      <tr>
                        <td>{{ l.sku || '—' }}</td>
                        <td>{{ l.description || '—' }}</td>
                        <td class="xnk-num">{{ l.quantity || '—' }}</td>
                        <td class="xnk-num">{{ l.unitPrice || '—' }}</td>
                        <td class="xnk-num">{{ l.lineTotal || '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </div>
            </details>
          }
        } @else if (!running() && !historyError()) {
          <p class="note" i18n>{{ i18n.t('Chứng từ này chưa được đối chiếu lần nào.') }}</p>
        }

        @if (checks().length > 1) {
          <h3 i18n>{{ i18n.t('Các lần đối chiếu') }}</h3>
          <ul>
            @for (c of checks(); track c.id) {
              <li>
                <button nz-button nzType="link" type="button" [attr.aria-pressed]="c.id === selected()?.id" (click)="selectedId.set(c.id)">
                  {{ timeText(c.createdAt) }} · {{ resultText(c.result) }}
                </button>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
})
export class DocumentAiCheckComponent implements OnChanges {
  protected readonly i18n = inject(XnkI18n);
  readonly document = input.required<DocumentItem>();

  private readonly api = inject(PLATFORM_API);
  private readonly access = inject(AccessContextStore);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);
  private loadedFor: string | null = null;

  readonly enabled = signal(false);
  readonly checks = signal<DocumentCheckItem[]>([]);
  readonly historyError = signal(false);
  readonly running = signal(false);
  readonly error = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);

  readonly selected = computed(() => this.checks().find((c) => c.id === this.selectedId()) ?? this.checks()[0] ?? null);
  readonly canRun = computed(() => {
    const d = this.document();
    return canRunAiCheck(this.access.user()?.permissions ?? [], filesOfCurrentVersion(d.files, d.currentVersion));
  });

  protected readonly resultText = checkResultLabel;
  protected readonly resultTone = checkResultTone;
  protected readonly codeText = findingCodeLabel;
  protected readonly severityText = findingSeverityLabel;
  protected readonly severityTone = findingSeverityTone;

  ngOnChanges(changes: SimpleChanges): void {
    // Trang cha tải lại chứng từ sau mỗi thao tác; chỉ hỏi trạng thái một lần cho mỗi chứng từ.
    const d = this.document();
    const key = `${d.id}:${d.type}`;
    if (!changes['document'] || this.loadedFor === key) {
      return;
    }
    this.loadedFor = key;
    this.enabled.set(false);
    this.checks.set([]);
    if (!supportsAiCheck(d.type)) {
      return;
    }
    this.api
      .getDocumentCheckStatus()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ enabled }) => {
          this.enabled.set(enabled);
          if (enabled) {
            this.loadHistory(d.id);
          }
        },
        // Không biết trạng thái thì coi như tắt: tính năng phụ, không làm phiền màn hình chứng từ.
        error: () => this.enabled.set(false),
      });
  }

  confirmRun(): void {
    this.modal.confirm({
      nzTitle: xnkT('Gửi chứng từ cho AI bên ngoài?'),
      nzContent: xnkT(
        'Nội dung tệp của chứng từ này sẽ được gửi tới một nhà cung cấp AI bên ngoài hệ thống để đọc. Chỉ tiếp tục khi được phép chia sẻ nội dung đó.',
      ),
      nzOkText: xnkT('Gửi và đối chiếu'),
      nzCancelText: xnkT('Hủy'),
      nzOnOk: () => this.run(),
    });
  }

  run(): void {
    if (this.running()) {
      return;
    }
    this.running.set(true);
    this.error.set(null);
    this.api
      .runDocumentCheck(this.document().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (check) => {
          this.running.set(false);
          this.checks.update((rows) => [check, ...rows.filter((r) => r.id !== check.id)]);
          this.selectedId.set(check.id);
        },
        error: (err: unknown) => {
          this.running.set(false);
          this.error.set(aiCheckErrorMessage(err));
        },
      });
  }

  protected timeText(iso: string): string {
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  }

  private loadHistory(documentId: string): void {
    this.api
      .listDocumentChecks(documentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.checks.set(rows);
          this.historyError.set(false);
        },
        error: () => this.historyError.set(true),
      });
  }
}
