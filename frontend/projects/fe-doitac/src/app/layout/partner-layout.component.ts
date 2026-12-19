import { Component, computed, effect, inject } from '@angular/core';
import { NzI18nService, en_US, vi_VN } from 'ng-zorro-antd/i18n';
import { AccessContextStore, AppShellComponent, XnkI18n, xnkT } from 'shared-ui';
import { partnerNavFor } from './partner-nav';

/** Khung cổng đối tác: dùng khung xnk-app-shell chung với menu riêng của đối tác. Ngôn ngữ chọn trên thanh bên. */
@Component({
  selector: 'xnk-partner-layout',
  imports: [AppShellComponent],
  template: `<xnk-app-shell [title]="title" [navItems]="navItems()" />`,
})
export class PartnerLayoutComponent {
  private readonly access = inject(AccessContextStore);
  private readonly nzI18n = inject(NzI18nService);
  private readonly i18n = inject(XnkI18n);

  readonly title = xnkT('Cổng đối tác XNK');

  constructor() {
    effect(() => this.nzI18n.setLocale(this.i18n.locale() === 'en' ? en_US : vi_VN));
  }

  readonly navItems = computed(() => partnerNavFor(this.access.user()));
}
