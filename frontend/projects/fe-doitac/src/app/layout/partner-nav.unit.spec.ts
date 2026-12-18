import { describe, expect, it } from 'vitest';
import type { CurrentUser } from 'shared-ui';
import { PARTNER_NAV_ENTRIES, partnerNavFor } from './partner-nav';

const PARTNER_ID = '10000000-0000-4000-8000-00000000000a';

function user(realm: string, permissions: string[]): CurrentUser {
  return { id: 'u1', realm, partnerId: realm === 'PARTNER' ? PARTNER_ID : null, roles: [], permissions, scopes: {} } as unknown as CurrentUser;
}

describe('partnerNavFor', () => {
  it('shows every partner entry to a partner with the order and document permissions', () => {
    const labels = partnerNavFor(user('PARTNER', ['order:read', 'document:read', 'document:download'])).map((i) => i.label);
    expect(labels).toEqual(['Overview', 'Orders', 'Documents']);
  });

  it('hides orders and documents when the partner lacks their read permissions', () => {
    const routes = partnerNavFor(user('PARTNER', [])).map((i) => i.route);
    expect(routes).toEqual(['/']);
  });

  it('shows nothing to an internal account', () => {
    expect(partnerNavFor(user('INTERNAL', ['order:read', 'document:read']))).toEqual([]);
  });

  it('shows nothing when there is no user yet', () => {
    expect(partnerNavFor(null)).toEqual([]);
  });

  it('contains only partner-facing routes, never admin, catalog or approval pages', () => {
    const allowed = ['/', '/orders', '/documents'];
    const routes = PARTNER_NAV_ENTRIES.map((e) => e.route);
    expect(routes.every((r) => allowed.includes(r))).toBe(true);
    const labels = PARTNER_NAV_ENTRIES.map((e) => e.label.toLowerCase()).join(' ');
    for (const internal of ['admin', 'user', 'catalog', 'partner list', 'approval', 'branch', 'product', 'tax', 'statement']) {
      expect(labels).not.toContain(internal);
    }
  });

  it('does not expose navigation items with internal permissions', () => {
    const perms = PARTNER_NAV_ENTRIES.flatMap((e) => [...e.permissions]);
    for (const p of ['user:read', 'partner:read', 'contract:read', 'finance:view', 'shipment:read']) {
      expect(perms).not.toContain(p);
    }
  });
});
