import { Component, signal } from '@angular/core';
import { AppShellComponent, NavItem, UiLocale } from 'shared-ui';

@Component({
  selector: 'app-root',
  imports: [AppShellComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  // The partner portal opens in English by default.
  readonly locale = signal<UiLocale>('en');

  // No permission filter yet: login is not connected in this preview.
  readonly navItems: NavItem[] = [
    { label: 'Overview', route: '/' },
    { label: 'Documents', route: '/documents' },
  ];
}
