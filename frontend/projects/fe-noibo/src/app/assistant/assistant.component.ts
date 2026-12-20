import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TopbarComponent, XnkI18n } from 'shared-ui';
import { AssistantChatComponent } from './assistant-chat.component';

/** Trang đầy đủ "Trợ lý XNK" (route /assistant): thanh trên + khung chat dùng chung. */
@Component({
  selector: 'xnk-assistant',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TopbarComponent, AssistantChatComponent],
  styles: `
    :host {
      display: block;
    }
    .page-title {
      margin: 0 0 var(--xnk-space-4);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Trợ lý XNK')]" />
    <h1 class="page-title" i18n>{{ i18n.t('Trợ lý XNK') }}</h1>
    <xnk-assistant-chat />
  `,
})
export class AssistantComponent {
  protected readonly i18n = inject(XnkI18n);
}
