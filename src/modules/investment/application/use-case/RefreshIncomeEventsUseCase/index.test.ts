import { InvestmentAssetClass } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';

import { mocks, setup, spies } from './index.mocks';

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-10T22:00:00Z'));
});
afterEach(() => jest.useRealTimers());

it('SHOULD upsert the fetched events AND suggest the ones the position allows', async () => {
  expect(await setup.execute()).toEqual({ created: 1, fetched: 1, purged: 0, skipped: false });

  expect(spies.fetchEvents.execute).toHaveBeenCalledTimes(1);
  expect(spies.incomes.upsertEvents).toHaveBeenCalledWith(mocks.fetched.income);
  expect(spies.incomes.createSuggestions).toHaveBeenCalledWith([
    { assetId: 'asset-1', eventId: 'ev-1', quantity: '300' },
  ]);
  expect(spies.incomes.runExclusive).toHaveBeenCalledWith(107001, expect.any(Function));
});

it('SHOULD use the fetch the job already did instead of fetching again (spec 132 FR 5)', async () => {
  await setup.execute(mocks.fetched);

  expect(spies.fetchEvents.execute).not.toHaveBeenCalled();
  expect(spies.incomes.upsertEvents).toHaveBeenCalledWith(mocks.fetched.income);
});

it('SHOULD skip an asset with no BUY and an event before its position existed', async () => {
  spies.incomes.findSuggestionInputs.mockResolvedValue({
    assets: [
      {
        assetClass: InvestmentAssetClass.BR_STOCK,
        assetId: 'asset-1',
        market: QuoteMarket.B3,
        operations: [],
        ticker: 'ITSA4',
      },
    ],
    existing: [],
    incomes: [],
    series: [],
  });
  spies.incomes.createSuggestions.mockResolvedValue(0);

  expect((await setup.execute()).created).toBe(0);
  expect(spies.incomes.createSuggestions).toHaveBeenCalledWith([]);
});

it('SHOULD do nothing WHEN another instance holds the lock', async () => {
  spies.incomes.runExclusive.mockResolvedValue(false);

  expect(await setup.execute()).toEqual({ created: 0, fetched: 0, purged: 0, skipped: true });
  expect(spies.incomes.upsertEvents).not.toHaveBeenCalled();
});

it('SHOULD purge the stale pending suggestions AFTER the events AND BEFORE the matcher, even with no provider answer (fix-8)', async () => {
  const order: string[] = [];

  spies.incomes.upsertEvents.mockImplementation(async () => {
    order.push('upsert');
    return [];
  });
  spies.incomes.deleteStaleSuggestions.mockImplementation(async () => {
    order.push('purge');
    return 2;
  });
  spies.incomes.findSuggestionInputs.mockImplementation(async () => {
    order.push('match');
    return { assets: [], existing: [], incomes: [], series: [] };
  });

  const result = await setup.execute({ corporate: [], income: [], keys: [] });

  expect(order).toEqual(['upsert', 'purge', 'match']);
  expect(spies.incomes.deleteStaleSuggestions).toHaveBeenCalledWith('2026-11-10');
  expect(result.purged).toBe(2);
});
