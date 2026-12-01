import { InvestmentOperationType } from '@investment/domain/enum';
import { Decimal8 } from '@shared/infra/decimal';

import { inputsOf, mocks, setup, spies } from './index.mocks';

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-19T22:00:00Z'));
});
afterEach(() => jest.useRealTimers());

it('SHOULD upsert the fetched events AND suggest the ones the position allows', async () => {
  expect(await setup.execute()).toEqual({ created: 1, fetched: 1, skipped: false });

  expect(spies.fetchEvents.execute).toHaveBeenCalledTimes(1);
  expect(spies.events.upsertEvents).toHaveBeenCalledWith(mocks.fetched.corporate);
  expect(spies.events.createSuggestions).toHaveBeenCalledWith([
    { assetId: 'asset-1', eventId: 'ev-1', quantity: '315' },
  ]);
  expect(spies.events.runExclusive).toHaveBeenCalledWith(108001, expect.any(Function));
});

it('SHOULD use the fetch the job already did instead of fetching again (spec 132 FR 5)', async () => {
  await setup.execute(mocks.fetched);

  expect(spies.fetchEvents.execute).not.toHaveBeenCalled();
  expect(spies.events.upsertEvents).toHaveBeenCalledWith(mocks.fetched.corporate);
});

it('SHOULD not suggest a data-com that is today or later', async () => {
  spies.events.findEvents.mockResolvedValue([{ ...mocks.event, recordDate: '2026-11-19' }]);
  spies.events.createSuggestions.mockResolvedValue(0);

  await setup.execute();

  expect(spies.events.createSuggestions).toHaveBeenCalledWith([]);
});

it('SHOULD not suggest an event the owner already entered by hand within 3 days', async () => {
  spies.events.findSuggestionInputs.mockResolvedValue(
    inputsOf([
      mocks.buy,
      {
        createdAt: new Date('2026-11-20T00:00:00Z'),
        date: '2026-11-20',
        event: { kind: 'BONUS', percent: Decimal8.parse('10'), unitCost: null },
        id: 'op-2',
        quantity: Decimal8.zero(),
        total: 0,
        type: InvestmentOperationType.BONUS,
      },
    ]),
  );
  spies.events.createSuggestions.mockResolvedValue(0);

  await setup.execute();

  expect(spies.events.createSuggestions).toHaveBeenCalledWith([]);
});

it('SHOULD skip an existing suggestion in any state', async () => {
  spies.events.findSuggestionInputs.mockResolvedValue({
    ...inputsOf([mocks.buy]),
    existing: ['asset-1:ev-1'],
  });
  spies.events.createSuggestions.mockResolvedValue(0);

  await setup.execute();

  expect(spies.events.createSuggestions).toHaveBeenCalledWith([]);
});

it('SHOULD report skipped WHEN another instance holds the lock', async () => {
  spies.events.runExclusive.mockResolvedValue(false);

  expect(await setup.execute()).toEqual({ created: 0, fetched: 0, skipped: true });
  expect(spies.events.upsertEvents).not.toHaveBeenCalled();
});
