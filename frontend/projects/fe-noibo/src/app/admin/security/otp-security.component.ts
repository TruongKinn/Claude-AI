import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzModalService } from 'ng-zorro-antd/modal';
import { TopbarComponent, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { HttpOtpSecurityApi, OTP_SECURITY_API, otpErrorDetail } from './otp-security.api';
import type { OtpSecurityStatus } from './otp-security.logic';
import {
  nextOtpTarget,
  otpConfirmText,
  otpStateLabel,
  otpSwitchState,
  realmSummary,
} from './otp-security.logic';
import { NzTableModule } from 'ng-zorro-antd/table';

const OTP_STYLES = `
  .switch-row { display: flex; align-items: center; gap: var(--xnk-space-3); margin: var(--xnk-space-4) 0; }
  .switch { position: relative; width: 48px; height: 26px; border-radius: 999px; border: 1px solid var(--xnk-rule);
    background: var(--xnk-surface-muted, #e5e7eb); cursor: pointer; padding: 0; flex: none; }
  .switch[aria-checked='true'] { background: var(--xnk-harbor); border-color: var(--xnk-harbor); }
  .switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%;
    background: var(--xnk-paper); transition: transform 0.15s ease; }
  .switch[aria-checked='true']::after { transform: translateX(22px); }
  .switch:disabled { opacity: 0.5; cursor: not-allowed; }
  .state-label { font-weight: 600; }
  .state-label--mixed { color: var(--xnk-status-rejected-fg); }
  .notice { margin: 0 0 var(--xnk-space-3); padding: 10px 14px; border-radius: 8px; border: 1px solid var(--xnk-rule); }
  .notice--ok { background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); }
  .notice--error { background: var(--xnk-status-rejected-bg); color: var(--xnk-status-rejected-fg); }
  .hint { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); max-width: 70ch; }
  .muted { color: var(--xnk-text-muted); }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: var(--xnk-text-sm); }
`;

/**
 * Công tắc xác thực hai lớp (OTP) cho quản trị viên. Trạng thái luôn đọc lại từ Keycloak qua GET; bật/tắt qua PUT
 * sau khi người dùng xác nhận. Route chỉ cho user:manage; backend vẫn kiểm tra quyền ở mỗi request.
 */
@Component({
  selector: 'xnk-otp-security-page',
  imports: [NzTableModule, NgClass, TopbarComponent],
  providers: [{ provide: OTP_SECURITY_API, useClass: HttpOtpSecurityApi }],
  styles: [LIST_PAGE_STYLES, OTP_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Quản trị', 'Bảo mật đăng nhập']" />

    <h1 class="page-title" i18n>{{ i18n.t('Xác thực hai lớp (OTP)') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Bật hoặc tắt yêu cầu mã OTP khi đăng nhập cho mọi realm nội bộ và đối tác. Trạng thái đọc trực tiếp từ Keycloak.'
        )
      }}
    </p>

    @if (loadError()) {
      <p class="notice notice--error" role="alert" i18n>
        {{ i18n.t('Không đọc được trạng thái OTP từ Keycloak. Thử lại sau.') }}
      </p>
    }

    @if (status(); as s) {
      <div class="switch-row">
        <button
          type="button"
          class="switch"
          role="switch"
          [attr.aria-checked]="s.enabled"
          [attr.aria-label]="'Xác thực hai lớp (OTP): ' + stateLabel(s)"
          [disabled]="busy()"
          (click)="requestToggle(s)"
        ></button>
        <span
          class="state-label"
          [ngClass]="{ 'state-label--mixed': switchState(s) === 'mixed' }"
          >{{ stateLabel(s) }}</span
        >
        @if (busy()) {
          <span class="muted" i18n>{{ i18n.t('Đang cập nhật…') }}</span>
        }
      </div>

      @if (switchState(s) === 'mixed') {
        <p class="notice notice--error" role="alert" i18n>
          {{
            i18n.t(
              'Cấu hình OTP chưa đồng bộ (bước đăng nhập và thiết lập OTP không khớp nhau, hoặc các realm khác nhau). Bấm công tắc để bật OTP ở mọi realm và đồng bộ lại.'
            )
          }}
        </p>
      }

      <div class="table-wrap">
        <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
          <thead>
            <tr>
              <th scope="col" i18n>Realm</th>
              <th scope="col" i18n>{{ i18n.t('Bước OTP trong luồng đăng nhập') }}</th>
              <th scope="col" i18n>{{ i18n.t('Thiết lập OTP khi đăng nhập') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (realm of s.realms; track realm.realm) {
              <tr>
                <td>
                  <span class="mono">{{ realm.realm }}</span>
                </td>
                <td>{{ realm.otpRequirement === 'REQUIRED' ? 'Bắt buộc' : 'Tắt' }}</td>
                <td>{{ realmSummary(realm) }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </div>

      <p class="hint" i18n>
        {{
          i18n.t(
            'Tắt OTP làm yếu bảo mật vì đăng nhập chỉ cần mật khẩu. Thay đổi áp dụng ngay cho lần đăng nhập tiếp theo và được ghi vào nhật ký kiểm toán.'
          )
        }}
      </p>
    }
  `,
})
export class OtpSecurityPageComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(OTP_SECURITY_API);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<OtpSecurityStatus | null>(null);
  readonly busy = signal(false);
  readonly loadError = signal(false);
  readonly notice = signal<{ tone: 'ok' | 'error'; text: string } | null>(null);
  private readonly noticeToast = showStatusNotice(this.notice, (n) => ({
    type: n.tone === 'ok' ? 'success' : 'error',
    text: n.text,
  }));

  readonly stateLabel = otpStateLabel;
  readonly switchState = otpSwitchState;
  readonly realmSummary = realmSummary;

  ngOnInit(): void {
    this.load();
  }

  requestToggle(current: OtpSecurityStatus): void {
    const target = nextOtpTarget(current);
    const text = otpConfirmText(target);
    this.modal.confirm({
      nzTitle: text.title,
      nzContent: text.content,
      nzOkText: target ? 'Bật OTP' : 'Tắt OTP',
      nzOkDanger: text.danger,
      nzCancelText: 'Hủy',
      nzOnOk: () => this.apply(target),
    });
  }

  private load(): void {
    this.api
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => {
          this.loadError.set(false);
          this.status.set(s);
        },
        error: () => this.loadError.set(true),
      });
  }

  private apply(target: boolean): void {
    this.busy.set(true);
    this.notice.set(null);
    this.api
      .set(target)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => {
          this.busy.set(false);
          this.status.set(s);
          this.notice.set({
            tone: 'ok',
            text: target ? 'Đã bật OTP ở mọi realm.' : 'Đã tắt OTP ở mọi realm.',
          });
        },
        error: (err: unknown) => {
          this.busy.set(false);
          const detail = otpErrorDetail(err);
          this.notice.set({
            tone: 'error',
            text:
              detail ??
              'Không cập nhật được OTP. Thử lại sau; trạng thái bên dưới là trạng thái thật trên Keycloak.',
          });
          // Đọc lại để hiển thị trạng thái thật (có thể một phần đã đổi nếu hoàn tác thất bại).
          this.load();
        },
      });
  }
}
