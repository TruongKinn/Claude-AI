import { Component, signal } from '@angular/core';
import { AppShellComponent, UiLocale } from 'shared-ui';
import { BRANCHES, NAV_ITEMS } from './data/xnk-dummy-data';

@Component({
  selector: 'app-root',
  imports: [AppShellComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly locale = signal<UiLocale>('vi');
  readonly navItems = NAV_ITEMS;
  readonly branches = BRANCHES;
}
