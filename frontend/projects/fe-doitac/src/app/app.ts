import { Component, signal } from '@angular/core';
import { AppShellComponent, AppShellTexts, IconComponent, NavItem, UiLocale } from 'shared-ui';

@Component({
  selector: 'app-root',
  imports: [AppShellComponent, IconComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  // The partner portal opens in English by default.
  readonly locale = signal<UiLocale>('en');

  readonly shellTexts: Partial<AppShellTexts> = {
    mainNav: 'Main navigation',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    language: 'Language',
  };

  // No permission filter yet: login is not connected in this preview.
  readonly navItems: NavItem[] = [
    { label: 'Overview', route: '/', icon: 'overview' },
    { label: 'Documents', route: '/documents', icon: 'document' },
  ];
}
