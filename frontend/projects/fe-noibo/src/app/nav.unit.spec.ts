import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { routes } from './app.routes';
import { PERMISSION_CODES } from './access/permission-codes';
import { NAV_ITEMS } from './nav';

/** Quyền của một route: lấy từ data.permissions, ở con của route cha có authGuard. */
function routePermissions(): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const parent = routes.find((r) => r.path === '');
  for (const child of parent?.children ?? []) {
    const perms = (child.data?.['permissions'] as string[] | undefined) ?? [];
    map.set(String(child.path), perms);
  }
  return map;
}

/** Quyền hiển thị menu, cùng quy tắc AppShell: mục có permissions chỉ hiện khi đủ mọi quyền. */
function visibleRoutes(granted: string[]): string[] {
  const set = new Set(granted);
  return NAV_ITEMS.filter((item) => !item.permissions || item.permissions.every((p) => set.has(p))).map((i) => i.route);
}

describe('navigation and route permissions', () => {
  it('uses only permission codes from the catalogue in navigation and routes', () => {
    const known = new Set<string>(PERMISSION_CODES);
    for (const item of NAV_ITEMS) {
      for (const p of item.permissions ?? []) {
        expect(known.has(p), `${item.route} uses unknown permission ${p}`).toBe(true);
      }
    }
    for (const [path, perms] of routePermissions()) {
      for (const p of perms) {
        expect(known.has(p), `route ${path} uses unknown permission ${p}`).toBe(true);
      }
    }
  });

  it('gives each menu item the same permissions as its route', () => {
    const byRoute = routePermissions();
    for (const item of NAV_ITEMS) {
      const path = item.route.replace(/^\//, '');
      if (path === '') continue;
      const routePerms = byRoute.get(path) ?? [];
      expect([...(item.permissions ?? [])].sort(), `menu ${item.route}`).toEqual([...routePerms].sort());
    }
  });

  it('hides user administration from a partner account', () => {
    const partnerPermissions = ['order:read', 'document:read', 'document:download'];
    const visible = visibleRoutes(partnerPermissions);
    expect(visible).toContain('/chung-tu');
    expect(visible).not.toContain('/nguoi-dung');
    expect(visible).not.toContain('/doi-tac');
    expect(visible).not.toContain('/san-pham');
  });

  it('shows user administration only with user:read', () => {
    expect(visibleRoutes(['user:read'])).toContain('/nguoi-dung');
    expect(visibleRoutes([])).not.toContain('/nguoi-dung');
  });

  it('keeps the overview visible without any permission', () => {
    expect(visibleRoutes([])).toContain('/');
  });
});
