import '@angular/localize/init';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AccessContextStore } from 'shared-ui';
import { describe, expect, it } from 'vitest';
import { FixtureTradeApi } from './fixture-trade.api';

const ISSUED = '60000000-0000-4000-8000-000000000001';

function setup(): FixtureTradeApi {
  TestBed.configureTestingModule({
    providers: [FixtureTradeApi, { provide: AccessContextStore, useValue: { user: () => null } }],
  });
  return TestBed.inject(FixtureTradeApi);
}

describe('FixtureTradeApi: L/C', () => {
  it('chuyển trạng thái ghi lịch sử và tăng phiên bản; phiên bản cũ bị từ chối', async () => {
    const api = setup();
    const { value, etag } = await firstValueFrom(api.getLetterOfCredit(ISSUED));
    const changed = await firstValueFrom(api.changeLetterOfCreditStatus(ISSUED, etag!, 'PRESENTED'));
    expect(changed.status).toBe('PRESENTED');
    expect(changed.history).toHaveLength(value.history!.length + 1);
    await expect(firstValueFrom(api.changeLetterOfCreditStatus(ISSUED, etag!, 'ACCEPTED'))).rejects.toMatchObject({ httpStatus: 409 });
  });

  it('từ chối bước không hợp lệ và hủy thiếu lý do', async () => {
    const api = setup();
    await expect(firstValueFrom(api.changeLetterOfCreditStatus(ISSUED, '2', 'PAID'))).rejects.toMatchObject({ httpStatus: 409 });
    await expect(firstValueFrom(api.changeLetterOfCreditStatus(ISSUED, '2', 'CANCELLED'))).rejects.toMatchObject({ httpStatus: 422 });
  });
});
