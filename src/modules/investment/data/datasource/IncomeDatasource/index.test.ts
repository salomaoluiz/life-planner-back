import { NotFoundException } from '@nestjs/common';

import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, spies } from './index.mocks';

describe('writeIncome', () => {
  beforeEach(() => {
    spies.accountFindUnique.mockResolvedValue({ owner: 'USER', owner_id: 'owner-1' });
    spies.transactionCreate.mockResolvedValue({ id: 'tx-1' });
    spies.incomeCreate.mockResolvedValue({ id: 'inc-1' });
  });

  it('SHOULD create the income, one locked INCOME row AND add a received amount to the account', async () => {
    expect(await setup.writeIncome(mocks.params)).toBe('inc-1');

    expect(spies.transactionCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        account_id: 'acc-1',
        category_id: 'cat-1',
        description: 'PETR4',
        external_lock: 'INVESTMENT',
        owner: 'USER',
        owner_id: 'owner-1',
        paid: true,
        type: 'INCOME',
        value: 7140,
      }),
    });
    expect(spies.incomeCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        asset_id: 'asset-1',
        created_by: 'user-1',
        net_amount: 7140,
        suggestion_id: null,
        transaction_id: 'tx-1',
        type: 'JCP',
      }),
    });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 7140 } },
      where: { id: 'acc-1' },
    });
  });

  it('SHOULD leave the ledger alone WHEN the income is planned', async () => {
    await setup.writeIncome({ ...mocks.params, paid: false });

    expect(spies.transactionCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ paid: false }),
    });
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD approve the suggestion in the same transaction', async () => {
    await setup.writeIncome({ ...mocks.params, suggestionId: 'sug-1' });

    expect(spies.incomeCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ suggestion_id: 'sug-1' }),
    });
    expect(spies.suggestionUpdate).toHaveBeenCalledWith({
      data: expect.objectContaining({ decided_by: 'user-1', status: 'APPROVED' }),
      where: { id: 'sug-1' },
    });
  });

  it('SHOULD move only the difference WHEN a planned income is received with another amount', async () => {
    spies.incomeFindUnique.mockResolvedValue({
      id: 'inc-1',
      transaction: { account_id: 'acc-1', paid: false, type: 'INCOME', value: 7140 },
      transaction_id: 'tx-1',
    });
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1', netAmount: 7215 });

    expect(spies.transactionUpdate).toHaveBeenCalledWith({
      data: expect.objectContaining({ paid: true, value: 7215 }),
      where: { id: 'tx-1' },
    });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 7215 } },
      where: { id: 'acc-1' },
    });
    expect(spies.suggestionUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD move the amount between accounts WHEN a received income changes account', async () => {
    spies.incomeFindUnique.mockResolvedValue({
      id: 'inc-1',
      transaction: { account_id: 'acc-0', paid: true, type: 'INCOME', value: 7140 },
      transaction_id: 'tx-1',
    });
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1' });

    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -7140 } },
      where: { id: 'acc-0' },
    });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 7140 } },
      where: { id: 'acc-1' },
    });
  });

  it('SHOULD give the amount back WHEN a received income goes back to planned', async () => {
    spies.incomeFindUnique.mockResolvedValue({
      id: 'inc-1',
      transaction: { account_id: 'acc-1', paid: true, type: 'INCOME', value: 7140 },
      transaction_id: 'tx-1',
    });
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1', paid: false });

    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -7140 } },
      where: { id: 'acc-1' },
    });
  });

  it('SHOULD write an income without finance: no row, no ledger, stored as received (spec 115)', async () => {
    expect(
      await setup.writeIncome({
        ...mocks.params,
        accountId: null,
        categoryId: null,
        withFinance: false,
      }),
    ).toBe('inc-1');

    expect(spies.transactionCreate).not.toHaveBeenCalled();
    expect(spies.accountUpdate).not.toHaveBeenCalled();
    expect(spies.incomeCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ received: true, transaction_id: null }),
    });
  });

  it('SHOULD delete the row and give a received amount back WHEN the income stops using finance (spec 115 FR 4)', async () => {
    spies.incomeFindUnique.mockResolvedValue({
      id: 'inc-1',
      transaction: { account_id: 'acc-1', paid: true, type: 'INCOME', value: 7140 },
      transaction_id: 'tx-1',
    });
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({
      ...mocks.params,
      accountId: null,
      categoryId: null,
      incomeId: 'inc-1',
      withFinance: false,
    });

    expect(spies.transactionDelete).toHaveBeenCalledWith({ where: { id: 'tx-1' } });
    expect(spies.incomeUpdate).toHaveBeenCalledWith({
      data: expect.objectContaining({ received: true, transaction_id: null }),
      where: { id: 'inc-1' },
    });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -7140 } },
      where: { id: 'acc-1' },
    });
  });

  it('SHOULD create the row of an income that had none WHEN it starts using finance (spec 115 FR 4)', async () => {
    spies.incomeFindUnique.mockResolvedValue({
      id: 'inc-1',
      transaction: null,
      transaction_id: null,
    });
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1' });

    expect(spies.transactionCreate).toHaveBeenCalledTimes(1);
    expect(spies.incomeUpdate).toHaveBeenCalledWith({
      data: expect.objectContaining({ received: true, transaction_id: 'tx-1' }),
      where: { id: 'inc-1' },
    });
  });

  it('SHOULD answer 404 for an unknown income OR account', async () => {
    spies.incomeFindUnique.mockResolvedValue(null);
    await expect(setup.writeIncome({ ...mocks.params, incomeId: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    spies.accountFindUnique.mockResolvedValue(null);
    await expect(setup.writeIncome(mocks.params)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('deleteIncome', () => {
  it('SHOULD delete the income AND its row, give a received amount back AND dismiss the suggestion', async () => {
    spies.incomeFindUnique.mockResolvedValue({
      asset_id: 'asset-1',
      suggestion_id: 'sug-1',
      transaction: { account_id: 'acc-1', paid: true, type: 'INCOME', value: 7140 },
      transaction_id: 'tx-1',
    });

    await setup.deleteIncome('inc-1');

    expect(spies.incomeDelete).toHaveBeenCalledWith({ where: { id: 'inc-1' } });
    expect(spies.transactionDelete).toHaveBeenCalledWith({ where: { id: 'tx-1' } });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -7140 } },
      where: { id: 'acc-1' },
    });
    expect(spies.suggestionUpdate).toHaveBeenCalledWith({
      data: { status: 'DISMISSED' },
      where: { id: 'sug-1' },
    });
  });

  it('SHOULD not touch the ledger WHEN the income was planned', async () => {
    spies.incomeFindUnique.mockResolvedValue({
      asset_id: 'asset-1',
      suggestion_id: null,
      transaction: { account_id: 'acc-1', paid: false, type: 'INCOME', value: 7140 },
      transaction_id: 'tx-1',
    });

    await setup.deleteIncome('inc-1');

    expect(spies.accountUpdate).not.toHaveBeenCalled();
    expect(spies.suggestionUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD do nothing for a missing income', async () => {
    spies.incomeFindUnique.mockResolvedValue(null);

    await setup.deleteIncome('inc-1');

    expect(spies.incomeDelete).not.toHaveBeenCalled();
  });
});

describe('reinvestment sync (spec 165 FR 15)', () => {
  beforeEach(() => {
    spies.accountFindUnique.mockResolvedValue({ owner: 'USER', owner_id: 'owner-1' });
    spies.transactionCreate.mockResolvedValue({ id: 'tx-1' });
    spies.incomeCreate.mockResolvedValue({ id: 'inc-1' });
  });

  function oldRow(overrides: Record<string, unknown> = {}) {
    return {
      asset: { owner: 'USER', owner_id: 'owner-1' },
      asset_id: 'asset-1',
      id: 'inc-1',
      payment_date: new Date('2026-10-30T00:00:00Z'),
      received: true,
      transaction: { account_id: 'acc-1', paid: true, type: 'INCOME', value: 7140 },
      transaction_id: 'tx-1',
      ...overrides,
    };
  }

  it('SHOULD recalculate the month of a received income right after the write, in ONE port call with the actor', async () => {
    spies.queryRaw.mockResolvedValue([{ owner: 'USER', owner_id: 'owner-1' }]);
    spies.incomeCreate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome(mocks.params);

    expect(spies.reinvestmentSync).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      months: ['2026-10'],
      owner: 'USER',
      ownerId: 'owner-1',
    });
  });

  it('SHOULD NOT call the sync WHEN the income is planned (create or edit)', async () => {
    spies.queryRaw.mockResolvedValue([{ owner: 'USER', owner_id: 'owner-1' }]);
    spies.incomeCreate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, paid: false });

    spies.incomeFindUnique.mockResolvedValue(oldRow({ received: false }));
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });
    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1', paid: false });

    expect(spies.reinvestmentSync).not.toHaveBeenCalled();
  });

  it('SHOULD recalculate ONLY the new month WHEN a planned income is received', async () => {
    spies.queryRaw.mockResolvedValue([{ owner: 'USER', owner_id: 'owner-1' }]);
    spies.incomeFindUnique.mockResolvedValue(oldRow({ received: false }));
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1' });

    expect(spies.reinvestmentSync).toHaveBeenCalledWith(
      expect.objectContaining({ months: ['2026-10'] }),
    );
  });

  it('SHOULD recalculate BOTH months WHEN a received income changes its payment date across months', async () => {
    spies.queryRaw.mockResolvedValue([{ owner: 'USER', owner_id: 'owner-1' }]);
    spies.incomeFindUnique.mockResolvedValue(oldRow());
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({
      ...mocks.params,
      incomeId: 'inc-1',
      paymentDate: '2026-12-15',
    });

    expect(spies.reinvestmentSync).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      months: ['2026-10', '2026-12'],
      owner: 'USER',
      ownerId: 'owner-1',
    });
  });

  it('SHOULD recalculate the old month WHEN a received income is unmarked OR stops using finance', async () => {
    spies.queryRaw.mockResolvedValue([{ owner: 'USER', owner_id: 'owner-1' }]);
    spies.incomeFindUnique.mockResolvedValue(oldRow());
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1', paid: false });

    expect(spies.reinvestmentSync).toHaveBeenCalledWith(
      expect.objectContaining({ months: ['2026-10'] }),
    );

    spies.reinvestmentSync.mockClear();
    await setup.writeIncome({
      ...mocks.params,
      accountId: null,
      categoryId: null,
      incomeId: 'inc-1',
      withFinance: false,
    });
    expect(spies.reinvestmentSync).toHaveBeenCalledWith(
      expect.objectContaining({ months: ['2026-10'] }),
    );
  });

  it('SHOULD recalculate WHEN the amount of a received income changes', async () => {
    spies.queryRaw.mockResolvedValue([{ owner: 'USER', owner_id: 'owner-1' }]);
    spies.incomeFindUnique.mockResolvedValue(oldRow());
    spies.incomeUpdate.mockResolvedValue({ id: 'inc-1' });

    await setup.writeIncome({ ...mocks.params, incomeId: 'inc-1', netAmount: 9000 });

    expect(spies.reinvestmentSync).toHaveBeenCalledWith(
      expect.objectContaining({ months: ['2026-10'] }),
    );
  });

  it('SHOULD recalculate the month of a deleted received income with the actor, AND skip a planned one', async () => {
    spies.incomeFindUnique.mockResolvedValue(oldRow({ suggestion_id: null }));

    await setup.deleteIncome('inc-1', 'user-actor');

    expect(spies.reinvestmentSync).toHaveBeenCalledWith({
      actorUserId: 'user-actor',
      months: ['2026-10'],
      owner: 'USER',
      ownerId: 'owner-1',
    });

    spies.reinvestmentSync.mockClear();
    spies.incomeFindUnique.mockResolvedValue(oldRow({ received: false, suggestion_id: null }));
    await setup.deleteIncome('inc-1');
    expect(spies.reinvestmentSync).not.toHaveBeenCalled();
  });
});

describe('reads', () => {
  it('SHOULD group the received incomes of the owner with ONE query (spec 165 FR 11)', async () => {
    spies.queryRaw.mockResolvedValue([
      { count: 2, currency: 'USD', net_amount: 1000, payment_date: '2026-12-10' },
    ]);

    await expect(
      setup.findReceivedIncomeGroups({
        from: '2026-12-01',
        owner: 'USER',
        ownerId: 'owner-1',
        to: '2026-12-31',
      }),
    ).resolves.toEqual([
      { count: 2, currency: 'USD', net_amount: 1000, payment_date: '2026-12-10' },
    ]);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD group the planned (not received) incomes with ONE query (spec 172 FR 6)', async () => {
    spies.queryRaw.mockResolvedValue([
      { count: 1, currency: 'BRL', net_amount: 500, payment_date: '2027-01-10' },
    ]);

    await expect(
      setup.findPlannedIncomeGroups({
        from: '2027-01-01',
        owner: 'USER',
        ownerId: 'owner-1',
        to: '2027-12-31',
      }),
    ).resolves.toEqual([
      { count: 1, currency: 'BRL', net_amount: 500, payment_date: '2027-01-10' },
    ]);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('"received" = false');
  });

  it('SHOULD read the pending suggestion estimates of the owner in ONE query (spec 172 FR 6)', async () => {
    spies.suggestionFindMany.mockResolvedValue([
      {
        event: {
          amount_per_unit: new Prisma.Decimal('0.15'),
          currency: 'BRL',
          payment_date: new Date('2027-01-20T00:00:00.000Z'),
        },
        quantity: new Prisma.Decimal('10'),
      },
    ]);

    await expect(
      setup.findPendingSuggestionEstimates({
        from: '2027-01-01',
        owner: 'USER',
        ownerId: 'owner-1',
        to: '2027-12-31',
      }),
    ).resolves.toEqual([
      {
        amount_per_unit: '0.15000000',
        currency: 'BRL',
        payment_date: '2027-01-20',
        quantity: '10.00000000',
      },
    ]);
    expect(spies.suggestionFindMany).toHaveBeenCalledTimes(1);
    expect(spies.suggestionFindMany.mock.calls[0][0].where).toEqual({
      asset: { owner: 'USER', owner_id: 'owner-1' },
      event: {
        payment_date: { gte: new Date('2027-01-01'), lte: new Date('2027-12-31') },
      },
      status: 'PENDING',
    });
  });

  it('SHOULD list with keyset, status, type AND period filters', async () => {
    spies.incomeFindMany.mockResolvedValue([]);

    await setup.findIncomes({
      cursor: { id: 'inc-9', paymentDate: '2026-10-30' },
      from: '2026-01-01',
      limit: 51,
      owners: [{ owner: 'USER' as never, ownerId: 'u' }],
      status: 'PLANNED',
      to: '2026-12-31',
      type: 'JCP' as never,
    });

    const args = spies.incomeFindMany.mock.calls[0][0];

    expect(args.take).toBe(51);
    expect(args.orderBy).toEqual([{ payment_date: 'desc' }, { id: 'desc' }]);
    expect(args.where.AND).toHaveLength(2);
    expect(args.where.asset).toEqual({ OR: [{ owner: 'USER', owner_id: 'u' }] });
    expect(args.where.type).toBe('JCP');
  });

  it('SHOULD list one asset without the owner filter', async () => {
    spies.incomeFindMany.mockResolvedValue([]);

    await setup.findIncomes({ assetId: 'asset-1', limit: 10, owners: [] });

    expect(spies.incomeFindMany.mock.calls[0][0].where).toMatchObject({ asset_id: 'asset-1' });
  });

  it('SHOULD read the default account from the earliest BUY with a row', async () => {
    spies.operationFindFirst.mockResolvedValue({ account_id: 'acc-1' });
    expect(await setup.findDefaultAccountId('asset-1')).toBe('acc-1');

    spies.operationFindFirst.mockResolvedValue(null);
    expect(await setup.findDefaultAccountId('asset-1')).toBeNull();
  });

  it('SHOULD read the last category of the type in the owner', async () => {
    spies.incomeFindFirst.mockResolvedValue({ transaction: { category_id: 'cat-9' } });
    expect(await setup.findLastIncomeCategoryId('USER' as never, 'u', 'JCP')).toBe('cat-9');

    spies.incomeFindFirst.mockResolvedValue(null);
    expect(await setup.findLastIncomeCategoryId('USER' as never, 'u', 'JCP')).toBeNull();
  });

  it('SHOULD total received (year) AND planned (all) incomes', async () => {
    spies.incomeAggregate
      .mockResolvedValueOnce({ _sum: { net_amount: 128460 } })
      .mockResolvedValueOnce({ _sum: { net_amount: null } });

    expect(
      await setup.incomeTotals('asset-1', new Date('2026-01-01'), new Date('2026-12-31')),
    ).toEqual({ planned: 0, received: 128460 });
  });

  it('SHOULD sum the received incomes of one asset per currency in ONE grouped query (spec 170)', async () => {
    spies.incomeGroupBy.mockResolvedValue([
      { _sum: { net_amount: 31_200 }, currency: 'BRL' },
      { _sum: { net_amount: null }, currency: 'USD' },
    ]);

    expect(
      await setup.sumReceivedByAsset('asset-1', new Date('2025-12-22'), new Date('2026-12-22')),
    ).toEqual([
      { currency: 'BRL', netAmount: 31_200 },
      { currency: 'USD', netAmount: 0 },
    ]);
    expect(spies.incomeGroupBy).toHaveBeenCalledTimes(1);
    expect(spies.incomeGroupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['currency'],
        where: expect.objectContaining({ received: true }),
      }),
    );
  });

  it('SHOULD look up by id, transaction id, category, events AND suggestions', async () => {
    spies.incomeFindUnique.mockResolvedValue({ id: 'inc-1' });
    spies.categoryFindUnique.mockResolvedValue({ id: 'cat-1' });
    spies.suggestionFindUnique.mockResolvedValue({ id: 'sug-1' });
    spies.suggestionFindMany.mockResolvedValue([]);
    spies.suggestionCount.mockResolvedValue(2);
    spies.eventFindMany.mockResolvedValue([]);

    expect(await setup.findIncomeById('inc-1')).toEqual({ id: 'inc-1' });
    expect(await setup.findIncomeByTransactionId('tx-1')).toEqual({ id: 'inc-1' });
    expect(await setup.findCategoryById('cat-1')).toEqual({ id: 'cat-1' });
    expect(await setup.findSuggestionById('sug-1')).toEqual({ id: 'sug-1' });
    expect(await setup.findPendingSuggestions(['asset-1'], '2026-11-10')).toEqual([]);
    expect(await setup.countPendingSuggestions('asset-1', '2026-11-10')).toBe(2);
    expect(await setup.findEvents([], new Date())).toEqual([]);
    expect(spies.eventFindMany).not.toHaveBeenCalled();

    await setup.findEvents([{ market: 'B3', ticker: 'PETR4' }], new Date('2026-01-01'));
    expect(spies.eventFindMany).toHaveBeenCalledTimes(1);
  });
});

describe('suggestions and events', () => {
  it('SHOULD create suggestions skipping duplicates, AND nothing for an empty list', async () => {
    spies.suggestionCreateMany.mockResolvedValue({ count: 1 });

    expect(await setup.createSuggestions([])).toBe(0);
    expect(await setup.createSuggestions([{ asset_id: 'a', event_id: 'e', quantity: '1' }])).toBe(
      1,
    );
    expect(spies.suggestionCreateMany).toHaveBeenCalledWith({
      data: [{ asset_id: 'a', event_id: 'e', quantity: '1' }],
      skipDuplicates: true,
    });
  });

  it('SHOULD reject a suggestion with who and when', async () => {
    await setup.rejectSuggestion('sug-1', 'user-1');

    expect(spies.suggestionUpdate).toHaveBeenCalledWith({
      data: expect.objectContaining({ decided_by: 'user-1', status: 'REJECTED' }),
      where: { id: 'sug-1' },
    });
  });

  describe('upsertEvents (spec 132 source priority)', () => {
    const base = {
      amountPerUnit: '0.47',
      currency: 'BRL',
      eventKey: 'B3:PETR4:DIVIDEND:2026-11-21',
      exDate: '2026-11-21',
      fetchedAt: new Date('2026-11-10T22:00:00Z'),
      market: 'B3' as never,
      paymentDate: null,
      source: 'b3',
      ticker: 'PETR4',
      type: 'DIVIDEND' as never,
    };

    beforeEach(() => {
      spies.eventFindUnique.mockResolvedValue(null);
      spies.eventFindMany.mockResolvedValue([]);
      spies.eventCreate.mockResolvedValue({ id: 'new' });
      spies.eventUpdate.mockResolvedValue({ id: 'updated' });
    });

    it('SHOULD create the event WHEN nothing is stored for the key or the day', async () => {
      expect(await setup.upsertEvents([base])).toEqual([{ id: 'new' }]);
      expect(spies.eventCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ event_key: base.eventKey, source: 'b3' }),
      });
    });

    it('SHOULD update the same key WHEN the source ranks equal or higher', async () => {
      spies.eventFindUnique.mockResolvedValue({ id: 'e1', source: 'yahoo' });

      expect(await setup.upsertEvents([base])).toEqual([{ id: 'updated' }]);
      expect(spies.eventUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'e1' } }),
      );
    });

    it('SHOULD leave the event alone WHEN a lower source asks to overwrite the same key', async () => {
      spies.eventFindUnique.mockResolvedValue({ id: 'e1', source: 'b3' });

      expect(await setup.upsertEvents([{ ...base, source: 'yahoo' }])).toEqual([]);
      expect(spies.eventUpdate).not.toHaveBeenCalled();
    });

    it('SHOULD turn a lower-source event of the same ex-date into the higher source one (new type and key)', async () => {
      spies.eventFindMany.mockResolvedValue([{ id: 'y1', source: 'yahoo' }]);

      await setup.upsertEvents([
        { ...base, eventKey: 'B3:PETR4:JCP:2026-11-21', type: 'JCP' as never },
      ]);

      expect(spies.eventUpdate).toHaveBeenCalledWith({
        data: expect.objectContaining({ event_key: 'B3:PETR4:JCP:2026-11-21', type: 'JCP' }),
        where: { id: 'y1' },
      });
      expect(spies.eventCreate).not.toHaveBeenCalled();
    });

    it('SHOULD skip a lower-source event WHEN a higher source already has that ex-date', async () => {
      spies.eventFindMany.mockResolvedValue([{ id: 'b1', source: 'b3' }]);

      expect(
        await setup.upsertEvents([
          { ...base, eventKey: 'B3:PETR4:DIVIDEND:2026-11-21', source: 'yahoo' },
        ]),
      ).toEqual([]);
      expect(spies.eventCreate).not.toHaveBeenCalled();
    });

    it('SHOULD keep two events of the SAME source on one ex-date (JCP and dividend)', async () => {
      spies.eventFindMany.mockResolvedValue([{ id: 'b1', source: 'b3' }]);

      await setup.upsertEvents([
        { ...base, eventKey: 'B3:PETR4:JCP:2026-11-21', type: 'JCP' as never },
      ]);

      expect(spies.eventCreate).toHaveBeenCalledTimes(1);
    });
  });

  it('SHOULD match assets of the tracked symbols AND read what the matcher needs', async () => {
    spies.assetFindMany.mockResolvedValue([
      { asset_class: 'BR_STOCK', id: 'a1', operations: [], ticker: 'PETR4' },
      { asset_class: 'FOREIGN_STOCK', id: 'a2', operations: [], ticker: 'PETR4' },
      { asset_class: 'BR_REIT', id: 'a3', operations: [], ticker: null },
    ]);
    spies.suggestionFindMany.mockResolvedValue([{ asset_id: 'a1', event_id: 'e1' }]);
    spies.incomeFindMany.mockResolvedValue([]);
    spies.seriesFindMany.mockResolvedValue([]);

    const inputs = await setup.findSuggestionInputs([{ market: 'B3', ticker: 'PETR4' }]);

    expect(inputs.assets.map((asset) => asset.asset_id)).toEqual(['a1']);
    expect(inputs.existing).toEqual([{ asset_id: 'a1', event_id: 'e1' }]);
  });
});

describe('runExclusive', () => {
  it('SHOULD run the callback only when the lock is free', async () => {
    const fn = jest.fn();

    spies.queryRaw.mockResolvedValueOnce([{ locked: false }]);
    expect(await setup.runExclusive(107001, fn)).toBe(false);
    expect(fn).not.toHaveBeenCalled();

    spies.queryRaw.mockResolvedValueOnce([{ locked: true }]);
    expect(await setup.runExclusive(107001, fn)).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('home summary reads (spec 109)', () => {
  it('SHOULD read every income of the owners in the period, selecting four scalars', async () => {
    const paymentDate = new Date('2026-11-10T00:00:00Z');
    const row = { currency: 'BRL', net_amount: 7140, payment_date: paymentDate, received: false };
    spies.incomeFindMany.mockResolvedValue([row]);
    const from = new Date('2026-11-01T00:00:00Z');
    const to = new Date('2026-11-30T00:00:00Z');

    expect(
      await setup.findMonthIncomesByOwners(
        [{ owner: OwnerType.USER, ownerId: 'owner-1' }],
        from,
        to,
      ),
    ).toEqual([row]);
    expect(spies.incomeFindMany).toHaveBeenCalledWith({
      select: { currency: true, net_amount: true, payment_date: true, received: true },
      where: {
        asset: { OR: [{ owner: 'USER', owner_id: 'owner-1' }] },
        payment_date: { gte: from, lte: to },
      },
    });
  });

  it('SHOULD count the pending suggestions of the assets in one query AND skip it for no assets', async () => {
    spies.suggestionCount.mockResolvedValue(2);

    expect(await setup.countPendingSuggestionsByAssets([], '2026-11-10')).toBe(0);
    expect(spies.suggestionCount).not.toHaveBeenCalled();
    expect(await setup.countPendingSuggestionsByAssets(['a', 'b'], '2026-11-10')).toBe(2);
    expect(spies.suggestionCount).toHaveBeenCalledWith({
      where: {
        asset_id: { in: ['a', 'b'] },
        event: { payment_date: { gte: new Date('2026-11-10T00:00:00.000Z') } },
        status: 'PENDING',
      },
    });
  });

  it('SHOULD list the pending suggestions of upcoming payments, nearest payment first', async () => {
    spies.suggestionFindMany.mockResolvedValue([]);

    await setup.findPendingSuggestions(['a'], '2026-11-10');

    expect(spies.suggestionFindMany).toHaveBeenCalledWith({
      include: { event: true },
      orderBy: [{ event: { payment_date: 'asc' } }, { asset: { ticker: 'asc' } }, { id: 'asc' }],
      where: {
        asset_id: { in: ['a'] },
        event: { payment_date: { gte: new Date('2026-11-10T00:00:00.000Z') } },
        status: 'PENDING',
      },
    });
  });

  it('SHOULD delete only PENDING suggestions without a payment date or with one before today', async () => {
    spies.suggestionDeleteMany.mockResolvedValue({ count: 3 });

    expect(await setup.deleteStaleSuggestions('2026-11-10')).toBe(3);
    expect(spies.suggestionDeleteMany).toHaveBeenCalledWith({
      where: {
        event: {
          OR: [
            { payment_date: null },
            { payment_date: { lt: new Date('2026-11-10T00:00:00.000Z') } },
          ],
        },
        status: 'PENDING',
      },
    });
  });
});

describe('dashboard reads (spec 110)', () => {
  it('SHOULD read the incomes of the owners dated in the period with scalars only, paid or not', async () => {
    spies.incomeFindMany.mockResolvedValue([{ asset_id: 'a' }]);
    const from = new Date('2026-01-01T00:00:00Z');
    const to = new Date('2026-11-04T00:00:00Z');

    expect(
      await setup.findDashboardIncomes([{ owner: OwnerType.USER, ownerId: 'owner-1' }], from, to),
    ).toEqual([{ asset_id: 'a' }]);
    expect(spies.incomeFindMany).toHaveBeenCalledTimes(1);
    expect(spies.incomeFindMany).toHaveBeenCalledWith({
      select: {
        asset_id: true,
        currency: true,
        net_amount: true,
        payment_date: true,
        received: true,
        type: true,
      },
      where: {
        asset: { OR: [{ owner: 'USER', owner_id: 'owner-1' }] },
        payment_date: { gte: from, lte: to },
      },
    });
  });
});
