import { Component, signal } from '@angular/core';
import { AppShellComponent, NavItem, UiLocale } from 'shared-ui';

@Component({
  selector: 'app-root',
  imports: [AppShellComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly locale = signal<UiLocale>('vi');

  // Tạm thời không lọc theo quyền: chưa có đăng nhập Keycloak trong bản xem trước.
  readonly navItems: NavItem[] = [
    { label: 'Tổng quan', route: '/' },
    { label: 'Chứng từ', route: '/chung-tu' },
  ];
}
