import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TopbarComponent, XnkI18n } from 'shared-ui';

/** Trang tạm cho các mục chưa làm. Tiêu đề lấy từ route.data['label'] (tên trong menu). */
@Component({
  selector: 'xnk-placeholder-page',
  imports: [TopbarComponent],
  styles: `
    :host {
      display: block;
    }
    .page-title {
      margin: 0 0 var(--xnk-space-6);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .empty {
      background: var(--xnk-paper);
      border: 1px dashed var(--xnk-rule);
      border-radius: 8px;
      padding: 56px var(--xnk-space-6);
      text-align: center;
    }
    .empty h2 {
      margin: 0 0 var(--xnk-space-2);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .empty p {
      margin: 0;
      color: var(--xnk-text-muted);
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="[label]" />

    <h1 class="page-title">{{ label }}</h1>
    <section class="empty" aria-labelledby="placeholder-title">
      <h2 id="placeholder-title">{{ i18n.t('Đang phát triển') }}</h2>
      <p>{{ i18n.t('Đang phát triển — màn hình này sẽ được làm ở phase sau.') }}</p>
    </section>
  `,
})
export class PlaceholderPageComponent {
  protected readonly i18n = inject(XnkI18n);
  readonly label: string = inject(ActivatedRoute).snapshot.data['label'] ?? '';
}
