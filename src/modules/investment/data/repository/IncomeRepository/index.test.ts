import { mocks, setup, spies } from './index.mocks';

it('SHOULD map an income AND answer undefined WHEN it does not exist', async () => {
  spies.findIncomeById.mockResolvedValueOnce(mocks.incomeRow);
  expect(await setup.findIncomeById('inc-1')).toMatchObject({ id: 'inc-1', paid: true });

  spies.findIncomeById.mockResolvedValueOnce(null);
  expect(await setup.findIncomeById('x')).toBeUndefined();
});

it('SHOULD read the received income groups of the requested months with ONE query (spec 165 FR 11)', async () => {
  spies.findReceivedIncomeGroups.mockResolvedValue([
    { count: 2, currency: 'USD', net_amount: 1000, payment_date: '2026-12-10' },
  ]);

  expect(
    await setup.findReceivedIncomeGroups({
      months: ['2026-12', '2026-10', '2026-12'],
      owner: 'USER' as never,
      ownerId: 'user-1',
    }),
  ).toEqual([{ count: 2, currency: 'USD', netAmount: 1000, paymentDate: '2026-12-10' }]);
  expect(spies.findReceivedIncomeGroups).toHaveBeenCalledWith({
    from: '2026-10-01',
    owner: 'USER',
    ownerId: 'user-1',
    to: '2026-12-31',
  });

  expect(
    await setup.findReceivedIncomeGroups({ months: [], owner: 'USER' as never, ownerId: 'u' }),
  ).toEqual([]);
  expect(spies.findReceivedIncomeGroups).toHaveBeenCalledTimes(1);
});

it('SHOULD read the planned income groups AND the suggestion estimates of the months (spec 172 FR 6)', async () => {
  spies.findPlannedIncomeGroups.mockResolvedValue([
    { count: 1, currency: 'BRL', net_amount: 500, payment_date: '2027-01-10' },
  ]);
  spies.findPendingSuggestionEstimates.mockResolvedValue([
    { amount_per_unit: '0.15', currency: 'BRL', payment_date: '2027-02-10', quantity: '10' },
  ]);
  const params = {
    months: ['2027-02', '2027-01', '2027-02'],
    owner: 'USER' as never,
    ownerId: 'u',
  };

  expect(await setup.findPlannedIncomeGroups(params)).toEqual([
    { count: 1, currency: 'BRL', netAmount: 500, paymentDate: '2027-01-10' },
  ]);
  expect(await setup.findPendingSuggestionEstimates(params)).toEqual([
    { amountPerUnit: '0.15', currency: 'BRL', paymentDate: '2027-02-10', quantity: '10' },
  ]);
  expect(spies.findPlannedIncomeGroups).toHaveBeenCalledWith({
    from: '2027-01-01',
    owner: 'USER',
    ownerId: 'u',
    to: '2027-02-28',
  });
  expect(spies.findPendingSuggestionEstimates).toHaveBeenCalledWith({
    from: '2027-01-01',
    owner: 'USER',
    ownerId: 'u',
    to: '2027-02-28',
  });

  expect(await setup.findPlannedIncomeGroups({ ...params, months: [] })).toEqual([]);
  expect(await setup.findPendingSuggestionEstimates({ ...params, months: [] })).toEqual([]);
  expect(spies.findPlannedIncomeGroups).toHaveBeenCalledTimes(1);
});

it('SHOULD map the list AND pass the filter through', async () => {
  spies.findIncomes.mockResolvedValue([mocks.incomeRow]);
  const filter = { limit: 51, owners: [] };

  expect(await setup.findIncomes(filter)).toHaveLength(1);
  expect(spies.findIncomes).toHaveBeenCalledWith(filter);
});

it('SHOULD map the link by transaction id', async () => {
  spies.findIncomeByTransactionId.mockResolvedValueOnce({ asset_id: 'asset-1', id: 'inc-1' });
  expect(await setup.findIncomeByTransactionId('tx-1')).toEqual({
    assetId: 'asset-1',
    incomeId: 'inc-1',
  });

  spies.findIncomeByTransactionId.mockResolvedValueOnce(null);
  expect(await setup.findIncomeByTransactionId('tx-2')).toBeUndefined();
});

it('SHOULD turn null defaults into undefined', async () => {
  spies.findDefaultAccountId.mockResolvedValueOnce(null);
  spies.findLastIncomeCategoryId.mockResolvedValueOnce(null);
  spies.findCategoryById.mockResolvedValueOnce(null);
  spies.findSuggestionById.mockResolvedValueOnce(null);

  expect(await setup.findDefaultAccountId('a')).toBeUndefined();
  expect(
    await setup.findLastIncomeCategoryId('USER' as never, 'u', 'JCP' as never),
  ).toBeUndefined();
  expect(await setup.findCategoryById('c')).toBeUndefined();
  expect(await setup.findSuggestionById('s')).toBeUndefined();
});

it('SHOULD map pending suggestions, AND skip the read WHEN there is no asset', async () => {
  expect(await setup.findPendingSuggestions([], '2026-11-10')).toEqual([]);
  expect(spies.findPendingSuggestions).not.toHaveBeenCalled();

  spies.findPendingSuggestions.mockResolvedValue([
    {
      asset_id: 'asset-1',
      event: mocks.event,
      event_id: 'ev-1',
      id: 'sug-1',
      quantity: { toFixed: () => '300.00000000' },
      status: 'PENDING',
    },
  ]);

  expect(await setup.findPendingSuggestions(['asset-1'], '2026-11-10')).toMatchObject([
    { id: 'sug-1', quantity: '300' },
  ]);
});

it('SHOULD map the matcher inputs to domain keys AND dates', async () => {
  spies.findSuggestionInputs.mockResolvedValue({
    assets: [
      {
        asset_id: 'asset-1',
        market: 'B3',
        operations: [
          {
            created_at: new Date('2026-01-01T00:00:00Z'),
            date: new Date('2026-01-10T00:00:00Z'),
            id: 'op-1',
            quantity: { toFixed: () => '300.00000000' },
            total: 1000,
            type: 'BUY',
          },
        ],
        ticker: 'PETR4',
      },
    ],
    existing: [{ asset_id: 'asset-1', event_id: 'ev-1' }],
    incomes: [
      {
        asset_id: 'asset-1',
        ex_date: new Date('2026-09-10T00:00:00Z'),
        payment_date: new Date('2026-10-30T00:00:00Z'),
        series_id: null,
        type: 'JCP',
      },
    ],
    series: [],
  });

  expect(await setup.findSuggestionInputs([])).toMatchObject({
    assets: [{ assetId: 'asset-1', operations: [{ date: '2026-01-10' }], ticker: 'PETR4' }],
    existing: ['asset-1:ev-1'],
    incomes: [{ exDate: '2026-09-10', paymentDate: '2026-10-30', type: 'JCP' }],
  });
});

it('SHOULD convert the dates it sends to the datasource', async () => {
  spies.findEvents.mockResolvedValue([mocks.event]);
  spies.incomeTotals.mockResolvedValue({ planned: 1, received: 2 });

  expect(await setup.findEvents([], '2026-01-01')).toMatchObject([{ exDate: '2026-11-21' }]);
  expect(spies.findEvents).toHaveBeenCalledWith([], new Date('2026-01-01T00:00:00Z'));
  expect(await setup.incomeTotals('asset-1', '2026-01-01', '2026-12-31')).toEqual({
    planned: 1,
    received: 2,
  });
});

it('SHOULD convert the period of the received sum (spec 170)', async () => {
  spies.sumReceivedByAsset.mockResolvedValue([{ currency: 'BRL', netAmount: 5 }]);

  expect(await setup.sumReceivedByAsset('asset-1', '2025-12-22', '2026-12-22')).toEqual([
    { currency: 'BRL', netAmount: 5 },
  ]);
  expect(spies.sumReceivedByAsset).toHaveBeenCalledWith(
    'asset-1',
    new Date('2025-12-22T00:00:00Z'),
    new Date('2026-12-22T00:00:00Z'),
  );
});

it('SHOULD translate suggestion rows AND delegate the writes', async () => {
  spies.createSuggestions.mockResolvedValue(1);
  spies.upsertEvents.mockResolvedValue([mocks.event]);
  spies.writeIncome.mockResolvedValue('inc-1');
  spies.runExclusive.mockResolvedValue(true);
  spies.countPendingSuggestions.mockResolvedValue(3);

  expect(await setup.createSuggestions([{ assetId: 'a', eventId: 'e', quantity: '1' }])).toBe(1);
  expect(spies.createSuggestions).toHaveBeenCalledWith([
    { asset_id: 'a', event_id: 'e', quantity: '1' },
  ]);
  expect(await setup.upsertEvents([])).toHaveLength(1);
  expect(await setup.writeIncome({} as never)).toBe('inc-1');
  expect(await setup.runExclusive(1, jest.fn())).toBe(true);
  expect(await setup.countPendingSuggestions('a', '2026-11-10')).toBe(3);

  await setup.deleteIncome('inc-1');
  await setup.rejectSuggestion('sug-1', 'user-1');

  expect(spies.deleteIncome).toHaveBeenCalledWith('inc-1');
  expect(spies.rejectSuggestion).toHaveBeenCalledWith('sug-1', 'user-1');
});

describe('home summary reads (spec 109)', () => {
  it('SHOULD send the month as dates AND map the month rows', async () => {
    spies.findMonthIncomesByOwners.mockResolvedValue([
      {
        currency: 'USD',
        net_amount: 1000,
        payment_date: new Date('2026-11-10T00:00:00Z'),
        received: false,
      },
    ]);
    const owners = [{ owner: 'USER' as never, ownerId: 'user-1' }];

    expect(await setup.findMonthIncomesByOwners(owners, '2026-11-01', '2026-11-30')).toEqual([
      { currency: 'USD', netAmount: 1000, paymentDate: '2026-11-10', received: false },
    ]);
    expect(spies.findMonthIncomesByOwners).toHaveBeenCalledWith(
      owners,
      new Date('2026-11-01T00:00:00Z'),
      new Date('2026-11-30T00:00:00Z'),
    );
  });

  it('SHOULD delegate the pending count by assets', async () => {
    spies.countPendingSuggestionsByAssets.mockResolvedValue(4);

    expect(await setup.countPendingSuggestionsByAssets(['a', 'b'], '2026-11-10')).toBe(4);
    expect(spies.countPendingSuggestionsByAssets).toHaveBeenCalledWith(['a', 'b'], '2026-11-10');
  });
});

it('SHOULD map the dashboard incomes with the paid flag of the finance row (spec 110)', async () => {
  spies.findDashboardIncomes.mockResolvedValue([
    {
      asset_id: 'asset-1',
      currency: 'BRL',
      net_amount: 7140,
      payment_date: new Date('2026-10-30T00:00:00Z'),
      received: true,
      type: 'JCP',
    },
    {
      asset_id: 'asset-2',
      currency: 'USD',
      net_amount: 500,
      payment_date: new Date('2026-11-20T00:00:00Z'),
      received: false,
      type: 'DIVIDEND',
    },
  ]);
  const owners = [{ owner: 'USER' as never, ownerId: 'owner-1' }];

  expect(await setup.findDashboardIncomes(owners, '2026-01-01', '2026-11-30')).toEqual([
    {
      assetId: 'asset-1',
      currency: 'BRL',
      netAmount: 7140,
      paid: true,
      paymentDate: '2026-10-30',
      type: 'JCP',
    },
    {
      assetId: 'asset-2',
      currency: 'USD',
      netAmount: 500,
      paid: false,
      paymentDate: '2026-11-20',
      type: 'DIVIDEND',
    },
  ]);
  expect(spies.findDashboardIncomes).toHaveBeenCalledWith(
    owners,
    new Date('2026-01-01T00:00:00.000Z'),
    new Date('2026-11-30T00:00:00.000Z'),
  );
});
