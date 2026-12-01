import { mocks, setup, spies } from './index.mocks';

const input = { accessibleOwners: mocks.owners as never, localDate: '2026-11-30' };

describe('GetMarketDataNoticesUseCase', () => {
  it('SHOULD return no notice WHEN the user holds no asset with a ticker', async () => {
    spies.investments.findAssetsByOwners.mockResolvedValue([
      { owner: 'USER', ownerId: 'user-1', ticker: null },
    ]);
    spies.marketData.findUsage.mockResolvedValue(mocks.usage(900));

    expect(await setup.execute(input)).toEqual({ investorOwners: [], notices: [] });
    expect(spies.marketData.findUsage).not.toHaveBeenCalled();
  });

  it('SHOULD list each investor owner once', async () => {
    expect((await setup.execute(input)).investorOwners).toEqual([
      { owner: 'USER', ownerId: 'user-1' },
    ]);
  });

  it('SHOULD warn at the job share (85%) with the percent AND the renewal day', async () => {
    spies.marketData.findUsage.mockResolvedValue(mocks.usage(870));

    expect((await setup.execute(input)).notices).toEqual([
      {
        percent: 87,
        reason: 'BRAPI_RESERVED',
        resetsOn: '2026-12-01',
        sourceId: 'BRAPI_RESERVED:2026-11',
      },
    ]);
    expect(spies.marketData.findUsage).toHaveBeenCalledWith('2026-11');
  });

  it('SHOULD warn once the quota is used up', async () => {
    spies.marketData.findUsage.mockResolvedValue(mocks.usage(1000));

    expect((await setup.execute(input)).notices).toEqual([
      expect.objectContaining({ reason: 'BRAPI_EXHAUSTED', sourceId: 'BRAPI_EXHAUSTED:2026-11' }),
    ]);
  });

  it('SHOULD stay quiet below the share', async () => {
    spies.marketData.findUsage.mockResolvedValue(mocks.usage(300));

    expect((await setup.execute(input)).notices).toEqual([]);
  });

  it('SHOULD count the tickers a close run of today left without a quote', async () => {
    spies.marketData.findCloseOutcomes.mockResolvedValue([
      { date: '2026-11-30', market: 'B3', missing: 3 },
      { date: '2026-11-30', market: 'US', missing: 1 },
      { date: '2026-11-27', market: 'US', missing: 5 },
    ]);

    expect((await setup.execute(input)).notices).toEqual([
      {
        count: 4,
        reason: 'CLOSE_MISSING',
        sourceId: 'CLOSE_MISSING:B32026-11-30,US2026-11-30',
      },
    ]);
  });

  it('SHOULD not warn about a complete close run', async () => {
    spies.marketData.findCloseOutcomes.mockResolvedValue([
      { date: '2026-11-30', market: 'B3', missing: 0 },
    ]);

    expect((await setup.execute(input)).notices).toEqual([]);
  });
});
