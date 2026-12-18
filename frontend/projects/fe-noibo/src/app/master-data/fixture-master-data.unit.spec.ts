import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { FixtureMasterDataApi } from './fixture-master-data.api';

const PARTNER_A = '10000000-0000-4000-8000-00000000000a';

describe('FixtureMasterDataApi partner writes', () => {
  it('keeps the stored masked taxNo and bankAccount when the update omits them', async () => {
    const api = new FixtureMasterDataApi();
    const { etag } = await firstValueFrom(api.getPartner(PARTNER_A));
    const updated = await firstValueFrom(
      api.updatePartner(PARTNER_A, etag ?? '', {
        code: 'DT-A',
        name: 'Renamed',
        country: 'CN',
        type: 'SUPPLIER',
        contacts: [],
      }),
    );
    expect(updated.name).toBe('Renamed');
    expect(updated.taxNo).toBe('****1234');
    expect(updated.bankAccount).toBe('****5678');
  });

  it('rejects a stale ETag with a conflict', async () => {
    const api = new FixtureMasterDataApi();
    await expect(
      firstValueFrom(
        api.updatePartner(PARTNER_A, '"999"', { code: 'DT-A', name: 'X', country: 'CN', type: 'SUPPLIER', contacts: [] }),
      ),
    ).rejects.toThrow('CONFLICT');
  });
});
