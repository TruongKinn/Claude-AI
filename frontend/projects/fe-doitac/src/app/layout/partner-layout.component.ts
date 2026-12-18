import { Component, computed, inject, signal } from '@angular/core';
import { AccessContextStore, AppShellComponent, UiLocale } from 'shared-ui';
import { partnerNavFor } from './partner-nav';

/**
 * Khung cổng đối tác: dùng khung xnk-app-shell chung với menu riêng của đối tác.
 * Trang con hiển thị trong vùng nội dung của khung. Giao diện mặc định tiếng Anh.
 */
@Component({
  selector: 'xnk-partner-layout',
  imports: [AppShellComponent],
  template: `
    <xnk-app-shell
      [title]="title"
      [navItems]="navItems()"
      [locale]="locale()"
      (localeChange)="locale.set($event)"
    />
  `,
})
export class PartnerLayoutComponent {
  private readonly access = inject(AccessContextStore);

  readonly title = 'XNK Partner Portal';
  readonly locale = signal<UiLocale>('en');
  readonly navItems = computed(() => partnerNavFor(this.access.user()));
}
