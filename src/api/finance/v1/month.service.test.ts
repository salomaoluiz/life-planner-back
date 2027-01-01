import { ForbiddenException } from '@nestjs/common';

import CreditCardEntityFixture from '@finance/domain/entity/mocks/CreditCardEntity.fixture';
import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { FinanceInboxKind, InvoiceStatus } from '@finance/domain/enum';
import { toUpcomingProjectionItem } from '@finance/domain/service/InboxProjection';

import { mocks, setup, spies } from './month.service.mocks';

const today = '2026-11-02';

it('SHOULD resolve access AND materialize the recurrences once, for the owners asked', async () => {
  const ownerIds = [mocks.userId];

  await setup.find(mocks.userId, '2026-11', ownerIds, undefined, today);

  expect(mocks.financeAccessService.resolve).toHaveBeenCalledTimes(1);
  expect(mocks.materializeRecurrencesUseCase.execute).toHaveBeenCalledTimes(1);
  expect(mocks.materializeRecurrencesUseCase.execute).toHaveBeenCalledWith({
    accessibleOwners: mocks.accessibleOwners,
    ownerIds,
    today,
  });
});

it('SHOULD read the month window of the rows, the invoices AND the balances, with the filter', async () => {
  const filter = { q: 'gym' };

  const result = await setup.find(mocks.userId, '2026-11', undefined, filter, today);

  expect(mocks.getTransactionsUseCase.execute).toHaveBeenCalledWith({
    accessibleOwners: mocks.accessibleOwners,
    filter: { currency: 'BRL', from: '2026-11-01', q: 'gym', to: '2026-11-30' },
    limit: 500,
    ownerIds: undefined,
    today,
  });
  expect(mocks.getInvoicesForListUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ filter: { ...filter, currency: 'BRL' }, month: '2026-11' }),
  );
  expect(mocks.getDailyBalancesUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ currency: 'BRL', month: '2026-11' }),
  );
  expect(result.month).toBe('2026-11');
  expect(result.rows).toEqual({
    items: [expect.objectContaining({ id: mocks.row.id })],
    nextCursor: null,
  });
  expect(result.lookups.categories[mocks.row.categoryId]).toBeDefined();
  expect(result.summary).toEqual(mocks.summary);
});

it('SHOULD read every part in the requested currency AND summarize in it (spec 103)', async () => {
  await setup.find(mocks.userId, '2026-11', undefined, undefined, today, 'USD');

  expect(mocks.getTransactionsUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({
      filter: { currency: 'USD', from: '2026-11-01', to: '2026-11-30' },
    }),
  );
  expect(mocks.getInvoicesForListUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ filter: { currency: 'USD' } }),
  );
  expect(mocks.getDailyBalancesUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ currency: 'USD' }),
  );
  expect(mocks.getMonthSummaryUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ currency: 'USD' }),
  );
});

it('SHOULD give the projections the requested currency (spec 103)', async () => {
  await setup.find(mocks.userId, '2027-01', undefined, undefined, today, 'EUR');

  expect(mocks.getProjectionsUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ filter: { currency: 'EUR' } }),
  );
});

it('SHOULD project only the series routine tasks drive for the current or a past month (spec 188 FR 7)', async () => {
  await setup.find(mocks.userId, '2026-11', undefined, undefined, today);
  await setup.find(mocks.userId, '2026-09', undefined, undefined, today);

  expect(mocks.getProjectionsUseCase.execute).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({ from: '2026-09', managedOnly: true, to: '2026-11' }),
  );
  expect(mocks.getProjectionsUseCase.execute).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({ from: '2026-07', managedOnly: true, to: '2026-09' }),
  );
});

it('SHOULD project from two months back (but after the current month) up to the month', async () => {
  await setup.find(mocks.userId, '2027-01', undefined, undefined, today);
  await setup.find(mocks.userId, '2026-12', undefined, undefined, today);

  expect(mocks.getProjectionsUseCase.execute).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({ from: '2026-12', to: '2027-01' }),
  );
  expect(mocks.getProjectionsUseCase.execute).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({ from: '2026-12', to: '2026-12' }),
  );
});

it('SHOULD give the summary ALL the rows by following the next cursors, AND answer only the first page', async () => {
  const second = { ...mocks.row, id: 'second' };

  mocks.getTransactionsUseCase.execute
    .mockResolvedValueOnce({ items: [mocks.row], nextCursor: 'cursor-1' })
    .mockResolvedValueOnce({ items: [second], nextCursor: null });

  const result = await setup.find(mocks.userId, '2026-11', undefined, undefined, today);

  expect(mocks.getTransactionsUseCase.execute).toHaveBeenCalledTimes(2);
  expect(mocks.getTransactionsUseCase.execute).toHaveBeenLastCalledWith(
    expect.objectContaining({ cursor: 'cursor-1' }),
  );
  expect(mocks.getMonthSummaryUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ accountRows: [mocks.row, second] }),
  );
  expect(result.rows.items).toHaveLength(1);
  expect(result.rows.nextCursor).toBe('cursor-1');
});

it('SHOULD answer empty balances instead of failing for a month past the balance horizon', async () => {
  const result = await setup.find(mocks.userId, '2030-01', undefined, undefined, today);

  expect(mocks.getDailyBalancesUseCase.execute).not.toHaveBeenCalled();
  expect(result.dailyBalances).toEqual({ accounts: [], days: [], month: '2030-01' });
});

it('SHOULD propagate Forbidden (403) from a use case', async () => {
  mocks.getTransactionsUseCase.execute.mockRejectedValueOnce(new ForbiddenException());

  await expect(setup.find(mocks.userId, '2026-11', undefined, undefined, today)).rejects.toThrow(
    ForbiddenException,
  );
});

it('SHOULD read the filter categories ONCE AND hand them to the rows, the invoices AND the projections (spec 083)', async () => {
  const categories = [{ id: 'market' }] as never;
  const filter = { categoryIds: ['market'], q: 'gym' };

  mocks.loadFilterCategoriesUseCase.execute.mockResolvedValue(categories);

  await setup.find(mocks.userId, '2027-01', undefined, filter, today);

  expect(mocks.loadFilterCategoriesUseCase.execute).toHaveBeenCalledTimes(1);
  expect(mocks.loadFilterCategoriesUseCase.execute).toHaveBeenCalledWith({
    accessibleOwners: mocks.accessibleOwners,
    filter,
  });

  for (const useCase of [
    mocks.getTransactionsUseCase,
    mocks.getInvoicesForListUseCase,
    mocks.getProjectionsUseCase,
  ]) {
    expect(useCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ preloaded: { categories } }),
    );
  }
});

it('SHOULD attach the transfer lookups of the month rows (spec 098)', async () => {
  const attached = { accounts: {}, categories: {}, creditCards: {}, tags: {}, transfers: {} };
  spies.transferLookupsService.attach.mockResolvedValueOnce(attached as never);

  const result = await setup.find(mocks.userId, '2026-11', undefined, undefined, today);

  expect(result.lookups).toBe(attached);
  expect(spies.transferLookupsService.attach).toHaveBeenCalledWith(
    mocks.accessibleOwners,
    expect.any(Array),
    expect.any(Object),
  );
});

it('SHOULD attach the split summaries of the invoices with ONE lookup (spec 130)', async () => {
  const card = new CreditCardEntityFixture().build();
  const detail = {
    card,
    credits: [],
    inbox: [],
    invoice: {
      amount: 100,
      amountDue: 100,
      carryIn: 0,
      closingDate: '2026-10-31',
      dueDate: '2026-11-10',
      earlyPaid: 0,
      listDate: '2026-11-05',
      net: 100,
      payment: null,
      paymentAfterDue: false,
      paymentDate: '2026-11-05',
      periodEnd: '2026-10-31',
      periodStart: '2026-10-01',
      referenceMonth: '2026-10',
      status: InvoiceStatus.CLOSED,
      total: 100,
    },
    purchaseCount: 1,
    purchases: [new TransactionEntityFixture().withCard(card.id, '2026-10').build()],
  };
  const splits = {
    'split-1': {
      date: '2026-11-24',
      description: 'Market',
      matchedCount: 1,
      matchedTotal: 100,
      partCount: 1,
      total: 100,
    },
  };

  mocks.getInvoicesForListUseCase.execute.mockResolvedValue([detail]);
  spies.splitLookupsService.forInvoices.mockResolvedValue([splits]);

  const result = await setup.find(mocks.userId, '2026-11', undefined, undefined, today);

  expect(spies.splitLookupsService.forInvoices).toHaveBeenCalledTimes(1);
  expect(result.invoices[0].splits).toEqual(splits);
});

describe('open "To record" items (spec 166)', () => {
  const personal = { owner: 'USER', ownerId: '5fb9220d-9b0f-4d32-a248-6492457c3890' };
  function item(id: string, patch: Record<string, unknown> = {}) {
    return {
      accountId: 'a',
      amount: 2000,
      categoryId: null,
      countsInBalance: true,
      creditCardId: null,
      description: `Item ${id}`,
      effectiveDate: '2026-11-05',
      id,
      item: {
        accountId: 'a',
        amount: 2000,
        categoryId: null,
        createdAt: new Date('2026-11-01T00:00:00.000Z'),
        creditCardId: null,
        currency: 'BRL',
        date: '2026-11-05',
        description: `Item ${id}`,
        id,
        kind: 'EXPENSE',
        missingFxCount: 0,
        month: null,
        owner: 'USER',
        ownerId: personal.ownerId,
        source: 'API',
        sourceText: null,
        tokenName: 'Wallet',
      },
      kind: 'EXPENSE',
      signed: -2000,
      sourceText: null,
      ...patch,
    };
  }

  it('SHOULD read the items once AND hand them to the balances, the invoices and the summary', async () => {
    const items = [item('1')];

    mocks.getInboxProjectionUseCase.execute.mockResolvedValueOnce(items);

    await setup.find(mocks.userId, '2026-11', undefined, undefined, today);

    expect(mocks.getInboxProjectionUseCase.execute).toHaveBeenCalledTimes(1);
    expect(mocks.getInboxProjectionUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'BRL', includeInbox: true, today }),
    );
    expect(mocks.getDailyBalancesUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ inbox: items }),
    );
    expect(mocks.getInvoicesForListUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ inbox: items }),
    );
    expect(mocks.getMonthSummaryUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ inbox: items }),
    );
  });

  it('SHOULD list only the items of the month that follow the filters, with countsInBalance', async () => {
    mocks.getInboxProjectionUseCase.execute.mockResolvedValueOnce([
      item('in-month'),
      item('other-month', { effectiveDate: '2026-12-02' }),
      item('other-account', { accountId: 'b' }),
      item('no-destination', { accountId: null, countsInBalance: false }),
    ]);

    const result = await setup.find(
      mocks.userId,
      '2026-11',
      undefined,
      { accountIds: ['a'] },
      today,
    );

    expect(result.inbox?.map((entry) => ('id' in entry ? entry.id : entry.key))).toEqual([
      'in-month',
    ]);
    expect(result.inbox?.[0]).toMatchObject({ countsInBalance: true, tokenName: 'Wallet' });
    expect(result.rows.items.every((row) => row.id !== 'in-month')).toBe(true);
  });

  it('SHOULD omit inbox and the summary fields WHEN the month has no item, AND ask for none when the switch is off', async () => {
    const result = await setup.find(
      mocks.userId,
      '2026-11',
      undefined,
      undefined,
      today,
      'BRL',
      false,
    );

    expect(result).not.toHaveProperty('inbox');
    expect(result.summary).not.toHaveProperty('inboxCount');
    expect(mocks.getInboxProjectionUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ includeInbox: false }),
    );
  });

  it('SHOULD expand the category filter to its descendants before matching items', async () => {
    mocks.expandCategoryIdsUseCase.execute.mockResolvedValueOnce(['parent', 'child']);
    mocks.getInboxProjectionUseCase.execute.mockResolvedValueOnce([
      item('child-item', { categoryId: 'child' }),
      item('plain'),
    ]);

    const result = await setup.find(
      mocks.userId,
      '2026-11',
      undefined,
      { categoryIds: ['parent'] },
      today,
    );

    expect(result.inbox?.map((entry) => ('id' in entry ? entry.id : entry.key))).toEqual([
      'child-item',
    ]);
  });

  it('SHOULD report the summary inbox fields WHEN there are items', async () => {
    mocks.getInboxProjectionUseCase.execute.mockResolvedValueOnce([item('1')]);
    mocks.getMonthSummaryUseCase.execute.mockResolvedValueOnce({
      currency: 'BRL',
      expense: 0,
      inboxCount: 1,
      inboxExpense: 2000,
      inboxIncome: 0,
      income: 0,
      projectedExpense: 0,
      projectedIncome: 0,
      toPay: 2000,
      toReceive: 0,
    });

    const result = await setup.find(mocks.userId, '2026-11', undefined, undefined, today);

    expect(result.summary).toMatchObject({ inboxCount: 1, inboxExpense: 2000, inboxIncome: 0 });
  });
});

describe('upcoming items (spec 172)', () => {
  const upcoming = {
    accountId: 'account-1',
    amount: 393610,
    assetId: null,
    categoryId: 'category-1',
    date: '2027-01-10',
    description: 'Apartment · parcela 15 de 360',
    estimated: false,
    financing: { amortization: 125000, fees: 5000, interest: 263610 },
    key: 'FINANCING:financing-1:2027-01',
    kind: FinanceInboxKind.EXPENSE,
    month: '2027-01',
    originId: 'financing-1',
    owner: 'USER' as never,
    ownerId: 'user-1',
    source: 'FINANCING' as const,
    toAccountId: null,
  };

  it('SHOULD ask for the upcoming items up to the end of the month AND pass the language', async () => {
    await setup.find(mocks.userId, '2027-01', undefined, undefined, today, 'BRL', true, 'en-US');

    expect(mocks.getInboxProjectionUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        includeUpcoming: true,
        locale: 'en-US',
        until: '2027-01-31',
      }),
    );
  });

  it('SHOULD list an upcoming row without id, with its key AND count it in the summary', async () => {
    mocks.getInboxProjectionUseCase.execute.mockResolvedValueOnce([
      toUpcomingProjectionItem(upcoming, today),
    ]);

    const result = await setup.find(mocks.userId, '2027-01', undefined, undefined, today);

    expect(result.inbox).toEqual([{ ...upcoming, countsInBalance: true, upcoming: true }]);
    expect(result.inbox?.[0]).not.toHaveProperty('id');
    expect(mocks.getMonthSummaryUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        inbox: [expect.objectContaining({ amount: 393610, key: upcoming.key })],
      }),
    );
  });
});

describe('routine lookups (spec 187 rule 20)', () => {
  it('SHOULD attach the routine lookups ONCE for the rows of the month', async () => {
    const attached = { accounts: {}, categories: {}, creditCards: {}, routines: {}, tags: {} };

    spies.routineLookupsService.attach.mockResolvedValueOnce(attached as never);

    const result = await setup.find(mocks.userId, '2026-11', undefined, undefined, today);

    expect(spies.routineLookupsService.attach).toHaveBeenCalledTimes(1);
    expect(result.lookups).toBe(attached);
  });
});
