import { Component, signal } from '@angular/core';
import { AppShellComponent, NavItem, UiLocale } from 'shared-ui';

@Component({
  selector: 'app-root',
  imports: [AppShellComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly title = 'XNK Partner Portal';

  // The partner portal opens in English by default.
  readonly locale = signal<UiLocale>('en');

  // No permission filter yet: login is not connected in this preview.
  readonly navItems: NavItem[] = [
    { label: 'Overview', route: '/', group: 'My account', icon: 'home' },
    { label: 'Documents', route: '/documents', group: 'My account', icon: 'doc', count: 2 },
    { label: 'Shipments', route: '/shipments', group: 'My account', icon: 'ship', count: 3 },
    { label: 'Statements', route: '/statements', group: 'My account', icon: 'wallet' },
  ];
}
