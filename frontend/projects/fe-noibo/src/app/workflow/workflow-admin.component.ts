import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { firstValueFrom } from 'rxjs';
import { TopbarComponent, XnkI18n, xnkT } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../shared/list-page.styles';
import { WORKFLOW_API, WorkflowDefinitionRecord } from './workflow.api';
import { parseDefinition, parseHolidays, workflowErrorMessage } from './workflow.logic';

/** Quản trị quy trình (/workflows): nạp định nghĩa JSON, công bố, đặt lịch làm việc từng nước. */
@Component({
  selector: 'xnk-workflow-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NzButtonModule, NzInputModule, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        display: grid;
        gap: var(--xnk-space-3);
        max-width: 960px;
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .card h2 {
        margin: 0;
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      textarea {
        font-family: var(--xnk-font-mono);
      }
      .days {
        display: flex;
        flex-wrap: wrap;
        gap: var(--xnk-space-3);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản trị'), i18n.t('Quy trình')]" />
    <h1 class="page-title">{{ i18n.t('Quy trình') }}</h1>

    @if (loadError()) {
      <p class="state error" role="alert">{{ loadError() }}</p>
    }
    <div class="table-wrap card">
      <table>
        <thead>
          <tr>
            <th>{{ i18n.t('Mã') }}</th>
            <th>{{ i18n.t('Phiên bản') }}</th>
            <th>{{ i18n.t('Trạng thái') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (d of definitions(); track d.id) {
            <tr>
              <td>{{ d.key }}</td>
              <td class="xnk-num">{{ d.version ?? '—' }}</td>
              <td>{{ d.status === 'PUBLISHED' ? i18n.t('Đã công bố') : i18n.t('Bản nháp') }}</td>
              <td>
                @if (d.status === 'DRAFT') {
                  <button nz-button type="button" [disabled]="busy()" (click)="publish(d)">{{ i18n.t('Công bố') }}</button>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4">{{ i18n.t('Chưa có định nghĩa quy trình.') }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    <section class="card">
      <h2>{{ i18n.t('Nạp định nghĩa mới') }}</h2>
      <input type="file" accept="application/json,.json" [attr.aria-label]="i18n.t('Chọn tệp JSON')" (change)="readFile($event)" />
      <textarea nz-input rows="10" [formControl]="json" [attr.aria-label]="i18n.t('Định nghĩa JSON')"></textarea>
      <div><button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="createDraft()">{{ i18n.t('Lưu bản nháp') }}</button></div>
    </section>

    <form class="card" [formGroup]="calendar" (ngSubmit)="saveCalendar()">
      <h2>{{ i18n.t('Lịch làm việc') }}</h2>
      <label>{{ i18n.t('Nước') }} <input nz-input formControlName="country" maxlength="2" /></label>
      <label>{{ i18n.t('Giờ mở cửa') }} <input nz-input type="time" formControlName="open" /></label>
      <label>{{ i18n.t('Giờ đóng cửa') }} <input nz-input type="time" formControlName="close" /></label>
      <fieldset class="days">
        <legend>{{ i18n.t('Ngày làm việc') }}</legend>
        @for (day of weekdays; track day.value) {
          <label><input type="checkbox" [checked]="workdays().includes(day.value)" (change)="toggleDay(day.value)" /> {{ i18n.t(day.label) }}</label>
        }
      </fieldset>
      <label>{{ i18n.t('Ngày nghỉ lễ (YYYY-MM-DD, mỗi dòng một ngày)') }}
        <textarea nz-input rows="4" formControlName="holidays"></textarea>
      </label>
      <p class="sub">{{ i18n.t('Lưu sẽ thay toàn bộ lịch và danh sách ngày lễ của nước này.') }}</p>
      <div><button nz-button nzType="primary" type="submit" [disabled]="busy()">{{ i18n.t('Lưu lịch') }}</button></div>
    </form>
  `,
})
export class WorkflowAdminComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(WORKFLOW_API);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  protected readonly definitions = signal<readonly WorkflowDefinitionRecord[]>([]);
  protected readonly busy = signal(false);
  protected readonly loadError = signal('');
  protected readonly json = new FormControl('', { nonNullable: true });
  protected readonly workdays = signal<number[]>([1, 2, 3, 4, 5]);
  protected readonly calendar = inject(FormBuilder).nonNullable.group({
    country: ['VN', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]],
    open: ['08:00', Validators.required],
    close: ['17:00', Validators.required],
    holidays: [''],
  });
  /** 1 = thứ Hai, theo ISO-8601 như backend. */
  protected readonly weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'].map(
    (label, i) => ({ label, value: i + 1 }),
  );

  ngOnInit(): void {
    void this.load();
  }

  protected toggleDay(day: number): void {
    this.workdays.update((d) => (d.includes(day) ? d.filter((x) => x !== day) : [...d, day].sort()));
  }

  protected async readFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) this.json.setValue(await file.text());
  }

  protected async createDraft(): Promise<void> {
    const parsed = parseDefinition(this.json.value);
    if (!parsed.definition) {
      this.message.error(parsed.error ?? '');
      return;
    }
    const body = parsed.definition;
    await this.run(() => firstValueFrom(this.api.createDraft(body)), xnkT('Đã lưu bản nháp.'));
  }

  protected publish(definition: WorkflowDefinitionRecord): void {
    this.modal.confirm({
      nzTitle: xnkT('Công bố quy trình "{key}"?', { key: definition.key }),
      nzContent: xnkT('Đơn mới sẽ chạy theo phiên bản này. Đơn đang chạy giữ phiên bản cũ.'),
      nzOnOk: () => this.run(() => firstValueFrom(this.api.publish(definition.id)), xnkT('Đã công bố.')),
    });
  }

  protected async saveCalendar(): Promise<void> {
    const v = this.calendar.getRawValue();
    const holidays = parseHolidays(v.holidays);
    if (this.calendar.invalid || v.open >= v.close || this.workdays().length === 0) {
      this.message.error(xnkT('Kiểm tra mã nước, giờ làm việc và ngày làm việc.'));
      return;
    }
    if (holidays.invalid.length) {
      this.message.error(xnkT('Ngày không hợp lệ: {list}', { list: holidays.invalid.join(', ') }));
      return;
    }
    await this.run(
      () =>
        firstValueFrom(
          this.api.saveCalendar(v.country.toUpperCase(), {
            open: v.open,
            close: v.close,
            workdays: this.workdays(),
            holidays: holidays.dates,
          }),
        ),
      xnkT('Đã lưu lịch làm việc.'),
    );
  }

  private async load(): Promise<void> {
    this.loadError.set('');
    try {
      this.definitions.set(await firstValueFrom(this.api.definitions()));
    } catch (err) {
      this.loadError.set(workflowErrorMessage(err));
    }
  }

  private async run(action: () => Promise<unknown>, done: string): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      this.message.success(done);
      await this.load();
    } catch (err) {
      this.message.error(workflowErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
