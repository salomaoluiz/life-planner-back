import { ForbiddenException } from '@nestjs/common';

import { build, setup, spies, usage } from './index.mocks';

const owners = [{ owner: 'USER', ownerId: 'u1' }];

function statusOf(view: Awaited<ReturnType<typeof setup.execute>>, provider: string) {
  return view.providers.find((row) => row.provider === provider)?.status;
}

describe('GetDataSourcesUseCase', () => {
  it('SHOULD return the month, the reset day AND every provider with its serves', async () => {
    const view = await setup.execute({ accessibleOwners: owners as never });

    expect(view.month).toBe('2026-11');
    expect(view.resetsOn).toBe('2026-12-01');
    expect(view.providers.map((row) => row.provider)).toEqual([
      'BRAPI',
      'FINNHUB',
      'YAHOO',
      'B3',
      'NASDAQ',
      'AWESOMEAPI',
      'PTAX',
    ]);
    expect(view.providers[0]).toMatchObject({
      calls: 0,
      jobSharePercent: 85,
      limit: 1000,
      official: true,
    });
    expect(view.providers[2]).toMatchObject({
      jobSharePercent: null,
      limit: null,
      official: false,
    });
    expect(view.providers[3].serves.sort()).toEqual(['CORPORATE', 'INCOME']);
    expect(view.kinds).toHaveLength(14);
    expect(spies.access.assertInvestor).toHaveBeenCalledWith(owners);
  });

  it('SHOULD roll the reset day over the year', async () => {
    jest.setSystemTime(new Date('2026-12-15T14:00:00Z'));
    spies.marketData.findUsage.mockResolvedValue([]);

    expect((await setup.execute({ accessibleOwners: owners as never })).resetsOn).toBe(
      '2027-01-01',
    );
  });

  it('SHOULD answer 403 WHEN the user is not an investor', async () => {
    spies.access.assertInvestor.mockRejectedValue(new ForbiddenException());

    await expect(setup.execute({ accessibleOwners: owners as never })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(spies.marketData.findUsage).not.toHaveBeenCalled();
  });

  it('SHOULD map the statuses: ACTIVE, STANDBY, RESERVED, EXHAUSTED, FAILING and DISABLED', async () => {
    spies.marketData.findAnswers.mockResolvedValue([
      {
        answeredAt: new Date('2026-11-30T13:05:00Z'),
        kind: 'QUOTE_INTRADAY',
        market: 'B3',
        provider: 'YAHOO',
      },
      {
        answeredAt: new Date('2026-11-20T13:05:00Z'),
        kind: 'QUOTE_CLOSE',
        market: 'B3',
        provider: 'FINNHUB',
      },
    ]);
    spies.marketData.findUsage.mockResolvedValue([
      usage('BRAPI', { calls: 870 }),
      usage('PTAX', { circuitOpenUntil: new Date('2026-11-30T15:00:00Z') }),
    ]);
    const view = await setup.execute({ accessibleOwners: owners as never });

    expect(statusOf(view, 'YAHOO')).toBe('ACTIVE');
    expect(statusOf(view, 'FINNHUB')).toBe('STANDBY');
    expect(statusOf(view, 'BRAPI')).toBe('RESERVED');
    expect(statusOf(view, 'PTAX')).toBe('FAILING');

    spies.marketData.findUsage.mockResolvedValue([usage('BRAPI', { calls: 1000 })]);
    expect(statusOf(await setup.execute({ accessibleOwners: owners as never }), 'BRAPI')).toBe(
      'EXHAUSTED',
    );

    const off = await build({ yahooEnabled: false });

    expect(statusOf(await off.execute({ accessibleOwners: owners as never }), 'YAHOO')).toBe(
      'DISABLED',
    );
  });

  it('SHOULD expose the last answer of each kind AND the last error code only', async () => {
    const answeredAt = new Date('2026-11-30T13:05:00Z');

    spies.marketData.findAnswers.mockResolvedValue([
      { answeredAt, kind: 'QUOTE_INTRADAY', market: 'B3', provider: 'YAHOO' },
    ]);
    spies.marketData.findUsage.mockResolvedValue([
      usage('YAHOO', { calls: 412, lastError: 'NO_DATA', lastErrorAt: answeredAt }),
    ]);

    const view = await setup.execute({ accessibleOwners: owners as never });
    const kind = view.kinds.find((row) => row.kind === 'QUOTE_INTRADAY' && row.market === 'B3');

    expect(kind).toMatchObject({
      chain: ['YAHOO', 'BRAPI'],
      lastAnsweredAt: answeredAt,
      lastProvider: 'YAHOO',
    });
    expect(view.providers[2]).toMatchObject({ calls: 412, lastError: 'NO_DATA' });
    expect(view.kinds.find((row) => row.kind === 'FX')?.lastProvider).toBeNull();
  });
});
