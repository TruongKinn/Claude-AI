import { describe, expect, it } from 'vitest';
import type { CurrentUser } from 'shared-ui';
import { fileDownloadAccess, isOwnedByPartner, isPartnerUser } from './partner-access';

const PARTNER_ID = '10000000-0000-4000-8000-00000000000a';
const OTHER_PARTNER_ID = '10000000-0000-4000-8000-00000000000b';

function user(overrides: Partial<Record<string, unknown>>): CurrentUser {
  return {
    id: '20000000-0000-4000-8000-000000000099',
    realm: 'PARTNER',
    partnerId: PARTNER_ID,
    roles: ['DOI_TAC'],
    permissions: ['order:read', 'document:read', 'document:download'],
    scopes: {},
    ...overrides,
  } as unknown as CurrentUser;
}

describe('isPartnerUser', () => {
  it('accepts a partner account that has its own partnerId', () => {
    expect(isPartnerUser(user({}))).toBe(true);
  });

  it('rejects internal accounts even if they carry a partnerId', () => {
    expect(isPartnerUser(user({ realm: 'INTERNAL' }))).toBe(false);
  });

  it('rejects a partner-realm account without a partnerId', () => {
    expect(isPartnerUser(user({ partnerId: null }))).toBe(false);
  });

  it('rejects a missing user', () => {
    expect(isPartnerUser(null)).toBe(false);
    expect(isPartnerUser(undefined)).toBe(false);
  });
});

describe('document and order visibility', () => {
  it('shows a record only when it belongs to the signed-in partner', () => {
    expect(isOwnedByPartner(PARTNER_ID, PARTNER_ID)).toBe(true);
  });

  it('hides another partner\'s record', () => {
    expect(isOwnedByPartner(OTHER_PARTNER_ID, PARTNER_ID)).toBe(false);
  });

  it('hides everything when the signed-in partner is unknown', () => {
    expect(isOwnedByPartner(PARTNER_ID, null)).toBe(false);
    expect(isOwnedByPartner(undefined, undefined)).toBe(false);
  });
});

describe('fileDownloadAccess', () => {
  const download = ['document:download'];

  it('allows download only for a CLEAN file with the download permission', () => {
    expect(fileDownloadAccess({ scanStatus: 'CLEAN' }, download)).toBe('downloadable');
  });

  it('shows scanning state, not a button, while the file is PENDING', () => {
    expect(fileDownloadAccess({ scanStatus: 'PENDING' }, download)).toBe('scanning');
  });

  it('never allows download of an INFECTED file', () => {
    expect(fileDownloadAccess({ scanStatus: 'INFECTED' }, download)).toBe('blocked');
  });

  it('blocks an unknown scan status', () => {
    expect(fileDownloadAccess({ scanStatus: '' }, download)).toBe('blocked');
  });

  it('hides the action entirely without document:download, even for a CLEAN file', () => {
    expect(fileDownloadAccess({ scanStatus: 'CLEAN' }, ['document:read'])).toBe('hidden');
    expect(fileDownloadAccess({ scanStatus: 'PENDING' }, [])).toBe('hidden');
  });
});
