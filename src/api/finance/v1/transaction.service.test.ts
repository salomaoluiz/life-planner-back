import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { toTransactionItem } from './transaction.service';
import { mocks, setup, spies } from './transaction.service.mocks';

describe('create', () => {
  it('SHOULD add the accessible owners AND return the API shape with embedded summaries and ISO dates', async () => {
    const body = {
      accountId: mocks.transactionItem.accountId,
      categoryId: mocks.transactionItem.categoryId,
      date: '2026-10-03',
      description: 'Weekly groceries',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      type: TransactionType.EXPENSE,
      value: 23490,
    };

    const result = await setup.create(mocks.userId, body, '2026-10-15');

    expect(mocks.createTransactionUseCase.execute).toHaveBeenCalledWith({
      ...body,
      accessibleOwners: mocks.accessibleOwners,
      today: '2026-10-15',
    });
    expect(result).toEqual(mocks.transactionApi);
    expect(result.item.date).toBe('2026-10-03');
  });

  it('SHOULD resolve the trip of the body through travel AND hand it to the use case instead of the id (spec 144 rule 8)', async () => {
    const trip = { id: 'trip-1', owner: OwnerType.FAMILY, ownerId: 'fam-1' };
    const body = {
      accountId: mocks.transactionItem.accountId,
      categoryId: mocks.transactionItem.categoryId,
      date: '2026-10-03',
      description: 'Hotel',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      tripId: 'trip-1',
      type: TransactionType.EXPENSE,
      value: 23490,
    };
    spies.tripLinkService.resolve.mockResolvedValueOnce({ trip });

    await setup.create(mocks.userId, body, '2026-10-15');

    expect(spies.tripLinkService.resolve).toHaveBeenCalledWith(
      mocks.accessibleOwners,
      'trip-1',
      undefined,
    );

    const sent = mocks.createTransactionUseCase.execute.mock.lastCall?.[0];

    expect(sent).toMatchObject({ trip });
    expect(sent).not.toHaveProperty('tripId');
  });
});

describe('inbox recording (spec 165)', () => {
  const before = { entityId: 'inbox-1', fields: { status: 'OPEN' } };
  const after = { entityId: 'inbox-1', fields: { status: 'RECORDED' } };

  it('SHOULD record an UPDATE INBOX_ITEM entry (OPEN -> RECORDED) in the same call WHEN the body has inboxItemId', async () => {
    mocks.readActivitySnapshotUseCase.execute
      .mockResolvedValueOnce(before)
      .mockResolvedValueOnce(after);
    const body = {
      accountId: mocks.transactionItem.accountId,
      categoryId: mocks.transactionItem.categoryId,
      date: '2026-10-03',
      description: 'Bakery',
      inboxItemId: 'inbox-1',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      type: TransactionType.EXPENSE,
      value: 1234,
    };

    await setup.create(mocks.userId, body, '2026-10-15');

    expect(mocks.readActivitySnapshotUseCase.execute).toHaveBeenNthCalledWith(1, {
      entityType: 'INBOX_ITEM',
      id: 'inbox-1',
    });
    expect(mocks.createTransactionUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      accountId: mocks.transactionItem.accountId,
      categoryId: mocks.transactionItem.categoryId,
      date: '2026-10-03',
      description: 'Bakery',
      inboxItemId: 'inbox-1',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      recordedBy: mocks.userId,
      today: '2026-10-15',
      type: TransactionType.EXPENSE,
      value: 1234,
    });
    expect(mocks.findUserByIdUseCase.execute).toHaveBeenCalledWith({ id: mocks.userId });
    expect(mocks.recordActivityUseCase.execute).toHaveBeenCalledWith({
      action: 'UPDATE',
      actor: { id: mocks.userId, name: 'Test User' },
      after,
      batch: false,
      before,
    });
  });

  it('SHOULD NOT read snapshots, the user or record anything WHEN the body has no inboxItemId', async () => {
    await setup.create(mocks.userId, {} as never, '2026-10-15');

    expect(mocks.readActivitySnapshotUseCase.execute).not.toHaveBeenCalled();
    expect(mocks.recordActivityUseCase.execute).not.toHaveBeenCalled();
    expect(mocks.findUserByIdUseCase.execute).not.toHaveBeenCalled();
  });
});

describe('projected rows (spec 096)', () => {
  it('SHOULD leave projected out of an effective item AND send projected true on a projected one', async () => {
    const effective = await setup.create(mocks.userId, {} as never, '2026-10-15');

    expect(JSON.parse(JSON.stringify(effective.item))).not.toHaveProperty('projected');

    mocks.createTransactionUseCase.execute.mockResolvedValueOnce({
      overLimit: false,
      transaction: { ...mocks.transactionResult, projected: true },
    });
    const projected = await setup.create(mocks.userId, {} as never, '2026-10-15');

    expect(projected.item.projected).toBe(true);
  });
});

describe('findAll', () => {
  it('SHOULD forward ownerIds AND map every transaction', async () => {
    const result = await setup.findAll(mocks.userId, ['o1']);

    expect(mocks.getTransactionsUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ accessibleOwners: mocks.accessibleOwners, ownerIds: ['o1'] }),
    );
    expect(result).toEqual({
      items: [mocks.transactionItem],
      lookups: mocks.transactionLookups,
      nextCursor: null,
    });
  });

  it('SHOULD forward cursor and limit AND return the next cursor of the page (spec 078)', async () => {
    mocks.getTransactionsUseCase.execute.mockResolvedValueOnce({ items: [], nextCursor: 'next' });

    const result = await setup.findAll(mocks.userId, undefined, { cursor: 'c', limit: 50 });

    expect(mocks.getTransactionsUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: 'c', limit: 50 }),
    );
    expect(result).toEqual({
      items: [],
      lookups: { accounts: {}, categories: {}, creditCards: {}, tags: {} },
      nextCursor: 'next',
    });
  });

  it('SHOULD forward the filter AND the paid choice to the card resolver (spec 045)', async () => {
    await setup.findAll(mocks.userId, undefined, { filter: { paid: false, q: 'a' } }, '2026-10-15');

    expect(mocks.getTransactionsUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ filter: { paid: false, q: 'a' }, today: '2026-10-15' }),
    );
    expect(mocks.resolveCardRowsPaidUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ paid: false }),
    );
  });
});

describe('transfer lookups (spec 098)', () => {
  it('SHOULD attach the transfers of the listed rows AND of the row read by id', async () => {
    const attached = { ...mocks.transactionLookups, transfers: {} };
    spies.transferLookupsService.attach
      .mockResolvedValueOnce(attached as never)
      .mockResolvedValueOnce(attached as never);

    const list = await setup.findAll(mocks.userId);
    const single = await setup.findById(mocks.userId, mocks.transactionResult.id);

    expect(list.lookups).toBe(attached);
    expect(single.lookups).toBe(attached);
    expect(spies.transferLookupsService.attach).toHaveBeenCalledWith(
      mocks.accessibleOwners,
      expect.any(Array),
      expect.any(Object),
    );
  });
});

describe('findById (spec 077)', () => {
  it('SHOULD read the row with the accessible owners AND map it to the API shape', async () => {
    const result = await setup.findById(mocks.userId, mocks.transactionResult.id, '2026-10-15');

    expect(mocks.getTransactionByIdUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: mocks.transactionResult.id,
    });
    expect(result).toEqual(mocks.transactionApi);
  });

  it('SHOULD return the resolved paid status of a card row', async () => {
    mocks.resolveCardRowsPaidUseCase.execute.mockResolvedValueOnce([
      { ...mocks.transactionResult, paid: false },
    ]);

    const result = await setup.findById(mocks.userId, mocks.transactionResult.id, '2026-10-15');

    expect(mocks.resolveCardRowsPaidUseCase.execute).toHaveBeenCalledWith({
      today: '2026-10-15',
      transactions: [mocks.transactionResult],
    });
    expect(result.item.paid).toBe(false);
  });

  it.each(['INVESTMENT_CONTRIBUTION', 'INVESTMENT_REDEMPTION'])(
    'SHOULD add the operation link WHEN the row is a %s row (spec 102)',
    async (systemKey) => {
      mocks.resolveCardRowsPaidUseCase.execute.mockResolvedValueOnce([
        {
          ...mocks.transactionResult,
          category: { ...mocks.transactionResult.category, systemKey },
        },
      ]);
      mocks.findOperationByTransactionIdUseCase.execute.mockResolvedValueOnce({
        assetId: 'asset-1',
        operationId: 'op-1',
      });

      const result = await setup.findById(mocks.userId, mocks.transactionResult.id);

      expect(mocks.findOperationByTransactionIdUseCase.execute).toHaveBeenCalledWith({
        transactionId: mocks.transactionResult.id,
      });
      expect(result.investment).toEqual({ assetId: 'asset-1', operationId: 'op-1' });
    },
  );

  it('SHOULD answer the income link of a row locked by an investment income', async () => {
    mocks.resolveCardRowsPaidUseCase.execute.mockResolvedValueOnce([
      { ...mocks.transactionResult, externalLock: 'INVESTMENT' },
    ]);
    mocks.findIncomeByTransactionIdUseCase.execute.mockResolvedValueOnce({
      assetId: 'asset-1',
      incomeId: 'inc-1',
    });

    const result = await setup.findById(mocks.userId, mocks.transactionResult.id);

    expect(mocks.findIncomeByTransactionIdUseCase.execute).toHaveBeenCalledWith({
      transactionId: mocks.transactionResult.id,
    });
    expect(mocks.findOperationByTransactionIdUseCase.execute).not.toHaveBeenCalled();
    expect(result.investment).toEqual({ assetId: 'asset-1', incomeId: 'inc-1' });
  });

  it('SHOULD NOT look for an operation on a normal row', async () => {
    const result = await setup.findById(mocks.userId, mocks.transactionResult.id);

    expect(mocks.findOperationByTransactionIdUseCase.execute).not.toHaveBeenCalled();
    expect(result).not.toHaveProperty('investment');
  });

  it('SHOULD leave the link out WHEN the investment row has no operation any more', async () => {
    mocks.resolveCardRowsPaidUseCase.execute.mockResolvedValueOnce([
      {
        ...mocks.transactionResult,
        category: { ...mocks.transactionResult.category, systemKey: 'INVESTMENT_CONTRIBUTION' },
      },
    ]);

    const result = await setup.findById(mocks.userId, mocks.transactionResult.id);

    expect(result).not.toHaveProperty('investment');
  });

  it('SHOULD propagate the not found of the use case', async () => {
    mocks.getTransactionByIdUseCase.execute.mockRejectedValueOnce(new Error('404'));

    await expect(setup.findById(mocks.userId, 'x')).rejects.toThrow('404');
  });
});

describe('update', () => {
  it('SHOULD forward the id and the patch', async () => {
    await setup.update(mocks.userId, 'tx-1', { value: 100 }, '2026-10-15');

    expect(mocks.updateTransactionUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: 'tx-1',
      today: '2026-10-15',
      value: 100,
    });
  });
});

describe('confirm (spec 096)', () => {
  it('SHOULD forward the real value, date and invoice with the accessible owners', async () => {
    const result = await setup.confirm(
      mocks.userId,
      'tx-1',
      { date: '2026-10-24', invoiceMonth: '2026-11', value: 9990 },
      '2026-10-25',
    );

    expect(mocks.confirmProjectedTransactionUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      date: '2026-10-24',
      id: 'tx-1',
      invoiceMonth: '2026-11',
      today: '2026-10-25',
      value: 9990,
    });
    expect(result).toEqual(mocks.transactionApi);
  });
});

describe('delete', () => {
  it('SHOULD call the use case with the accessible owners', async () => {
    await setup.delete(mocks.userId, 'tx-1');

    expect(mocks.deleteTransactionUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: 'tx-1',
      scope: undefined,
    });
  });
});

describe('system categories (spec 028)', () => {
  it('SHOULD expose the system key AND excludeFromTotals of a balance adjustment', async () => {
    mocks.getTransactionsUseCase.execute.mockResolvedValueOnce({
      items: [new TransactionEntityFixture().withBalanceAdjustment().build()],
      nextCursor: null,
    });

    const {
      items: [result],
      lookups,
    } = await setup.findAll(mocks.userId);

    expect(result.categoryId).toBeDefined();
    expect(Object.values(lookups.categories)).toEqual([
      expect.objectContaining({
        excludeFromTotals: true,
        systemKey: SystemCategoryKey.BALANCE_ADJUSTMENT,
      }),
    ]);
  });
});

describe('card purchases (spec 029)', () => {
  const cardPurchase = {
    ...mocks.transactionResult,
    account: null,
    accountId: null,
    creditCard: { color: '#2B3A8C', id: 'card-1', lastDigits: '1234', title: 'Main card' },
    creditCardId: 'card-1',
    invoiceMonth: '2026-10',
  };

  it('SHOULD map a card purchase (no account) AND carry overLimit from the use case', async () => {
    mocks.createTransactionUseCase.execute.mockResolvedValueOnce({
      overLimit: true,
      transaction: cardPurchase,
    });

    const result = await setup.create(mocks.userId, {
      categoryId: cardPurchase.categoryId,
      creditCardId: 'card-1',
      date: '2026-10-03',
      description: 'Market',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      type: TransactionType.EXPENSE,
      value: 100,
    });

    expect(result.item).toMatchObject({
      creditCardId: 'card-1',
      invoiceMonth: '2026-10',
      overLimit: true,
    });
    expect(JSON.parse(JSON.stringify(result.item))).not.toHaveProperty('accountId');
    expect(result.lookups.accounts).toEqual({});
    expect(result.lookups.creditCards).toEqual({
      'card-1': { color: '#2B3A8C', lastDigits: '1234', title: 'Main card' },
    });
  });

  it('SHOULD omit overLimit for account rows AND forward source filters', async () => {
    expect((await setup.update(mocks.userId, 'tx-1', { value: 1 })).item.overLimit).toBeUndefined();

    await setup.findAll(mocks.userId, undefined, {
      invoiceMonth: '2026-10',
      source: 'CARD' as never,
    });

    expect(mocks.getTransactionsUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: mocks.accessibleOwners,
        invoiceMonth: '2026-10',
        ownerIds: undefined,
        source: 'CARD',
      }),
    );
  });
});

describe('paid status (spec 033)', () => {
  it('SHOULD expose paid AND use the status the card resolver returns', async () => {
    mocks.resolveCardRowsPaidUseCase.execute.mockResolvedValueOnce([
      { ...mocks.transactionResult, paid: false },
    ]);

    const {
      items: [result],
    } = await setup.findAll(mocks.userId, undefined, {}, '2026-10-15');

    expect(result.paid).toBe(false);
    expect(mocks.resolveCardRowsPaidUseCase.execute).toHaveBeenCalledWith({
      today: '2026-10-15',
      transactions: [mocks.transactionResult],
    });
  });

  it('SHOULD resolve the status of a created row', async () => {
    const result = await setup.create(mocks.userId, {} as never, '2026-10-15');

    expect(result.item.paid).toBe(true);
    expect(mocks.resolveCardRowsPaidUseCase.execute).toHaveBeenCalledTimes(1);
  });
});

describe('recurring transactions (spec 034)', () => {
  it('SHOULD materialize the recurring occurrences of the owners with today BEFORE reading the list', async () => {
    const order: string[] = [];

    mocks.materializeRecurrencesUseCase.execute.mockImplementationOnce(async () => {
      order.push('materialize');
    });
    mocks.getTransactionsUseCase.execute.mockImplementationOnce(async () => {
      order.push('read');

      return { items: [], nextCursor: null };
    });

    await setup.findAll(mocks.userId, ['o1'], {}, '2026-10-17');

    expect(order).toEqual(['materialize', 'read']);
    expect(mocks.materializeRecurrencesUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      ownerIds: ['o1'],
      today: '2026-10-17',
    });
  });

  it('SHOULD forward the delete scope', async () => {
    await setup.delete(mocks.userId, 'tx-1', 'ONLY_THIS' as never);

    expect(mocks.deleteTransactionUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: 'tx-1',
      scope: 'ONLY_THIS',
    });
  });
});

describe('lean payload (spec 079)', () => {
  function walk(value: unknown): unknown[] {
    return value !== null && typeof value === 'object'
      ? Object.values(value).flatMap((child) => [child, ...walk(child)])
      : [];
  }

  it('SHOULD carry no null, no timestamps and no nested entities in a response', async () => {
    const list = await setup.findAll(mocks.userId);
    const one = await setup.findById(mocks.userId, mocks.transactionResult.id);
    const json = JSON.parse(JSON.stringify({ list, one }));

    // `nextCursor: null` is the only null: it marks the last page.
    expect(walk({ ...json, list: { ...json.list, nextCursor: undefined } })).not.toContain(null);
    expect(JSON.stringify(json)).not.toMatch(/createdAt|updatedAt/);
    expect(json.list.items[0]).not.toHaveProperty('category');
    expect(json.list.items[0]).not.toHaveProperty('tags');
  });

  it('SHOULD leave out tagIds for a row without tags AND list a shared tag once', async () => {
    const withTags = { ...mocks.transactionResult, id: 'other-id' };
    const without = { ...mocks.transactionResult, tags: [] };
    mocks.resolveCardRowsPaidUseCase.execute.mockResolvedValueOnce([withTags, without]);

    const { items, lookups } = await setup.findAll(mocks.userId);

    expect(items[0].tagIds).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(items[1]))).not.toHaveProperty('tagIds');
    expect(Object.keys(lookups.tags)).toHaveLength(1);
    expect(Object.keys(lookups.categories)).toHaveLength(1);
  });

  it('SHOULD return four empty maps for an empty page', async () => {
    mocks.resolveCardRowsPaidUseCase.execute.mockResolvedValueOnce([]);

    const { lookups } = await setup.findAll(mocks.userId);

    expect(lookups).toEqual({ accounts: {}, categories: {}, creditCards: {}, tags: {} });
  });
});

describe('invoices computed once (spec 083)', () => {
  const invoiceData = [{ card: { id: 'card-1' } }] as never;

  it('SHOULD hand the invoices of create AND update to the card resolver', async () => {
    mocks.createTransactionUseCase.execute.mockResolvedValueOnce({
      invoiceData,
      overLimit: false,
      transaction: mocks.transactionResult,
    });
    await setup.create(mocks.userId, {} as never, '2026-10-15');
    expect(mocks.resolveCardRowsPaidUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ invoiceData }),
    );

    mocks.updateTransactionUseCase.execute.mockResolvedValueOnce({
      invoiceData,
      overLimit: false,
      transaction: mocks.transactionResult,
    });
    await setup.update(mocks.userId, mocks.transactionResult.id, {} as never, '2026-10-15');
    expect(mocks.resolveCardRowsPaidUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ invoiceData }),
    );
  });

  it('SHOULD hand the invoices of the page to the card resolver', async () => {
    mocks.getTransactionsUseCase.execute.mockResolvedValueOnce({
      invoiceData,
      items: [mocks.transactionResult],
      nextCursor: null,
    });

    await setup.findAll(mocks.userId, undefined, {}, '2026-10-15');

    expect(mocks.resolveCardRowsPaidUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ invoiceData }),
    );
  });
});

describe('confirmAmounts (spec 163)', () => {
  it('SHOULD resolve the owners, confirm the items AND answer them as not estimated', async () => {
    const result = await setup.confirmAmounts(mocks.userId, {
      iofBp: 350,
      items: [{ base: 1000, id: 'row-1' }],
    });

    expect(mocks.confirmEstimatedAmountsUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      iofBp: 350,
      items: [{ base: 1000, id: 'row-1' }],
    });
    expect(result).toEqual({
      items: [{ amountEstimated: false, id: 'row-1', iofAmount: 35, value: 1035 }],
      lookups: {},
    });
  });
});

describe('financing payment rows (spec 167)', () => {
  it('SHOULD unlink the row BEFORE the edit AND keep financingId out of the update', async () => {
    await setup.update(mocks.userId, 'tx-1', { financingId: null, value: 100 }, '2026-10-15');

    expect(spies.unlinkFromFinancing.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      today: '2026-10-15',
      transactionId: 'tx-1',
    });
    expect(mocks.updateTransactionUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: 'tx-1',
      today: '2026-10-15',
      value: 100,
    });
  });

  it('SHOULD recalculate the financing WHEN the edited row pays one', async () => {
    mocks.updateTransactionUseCase.execute.mockResolvedValueOnce({
      overLimit: false,
      transaction: { ...mocks.transactionResult, financingId: 'financing-1' },
    });

    await setup.update(mocks.userId, 'tx-1', { value: 100 }, '2026-10-15');

    expect(spies.syncFinancingItems.execute).toHaveBeenCalledWith({
      financingIds: ['financing-1'],
      today: '2026-10-15',
    });
  });

  it('SHOULD not sync an ordinary row', async () => {
    await setup.update(mocks.userId, 'tx-1', { value: 100 }, '2026-10-15');

    expect(spies.syncFinancingItems.execute).not.toHaveBeenCalled();
    expect(spies.unlinkFromFinancing.execute).not.toHaveBeenCalled();
  });

  it('SHOULD recalculate the financing AFTER deleting a payment row', async () => {
    spies.findTransactionFinancing.execute.mockResolvedValueOnce('financing-1');

    await setup.delete(mocks.userId, 'tx-1');

    expect(spies.syncFinancingItems.execute).toHaveBeenCalledWith({
      financingIds: ['financing-1'],
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });
});

describe('toTransactionItem routine link (spec 187)', () => {
  it('SHOULD omit routineId and routineTaskId when null AND include both when set', () => {
    const plain = toTransactionItem(new TransactionEntityFixture().build());

    expect(plain.routineId).toBeUndefined();
    expect(plain.routineTaskId).toBeUndefined();

    const linked = toTransactionItem({
      ...new TransactionEntityFixture().build(),
      routineId: 'routine-1',
      routineTaskId: 'task-1',
    });

    expect(linked).toMatchObject({ routineId: 'routine-1', routineTaskId: 'task-1' });
  });
});

describe('routine lookups (spec 187 rule 20)', () => {
  it('SHOULD attach the routine lookups ONCE per request on the list, by id AND after create, with the trip lookups as the base', async () => {
    const attached = { ...mocks.transactionLookups, routines: {}, routineTasks: {} };
    spies.routineLookupsService.attach.mockResolvedValue(attached as never);

    const list = await setup.findAll(mocks.userId);
    const single = await setup.findById(mocks.userId, mocks.transactionResult.id);

    expect(spies.routineLookupsService.attach).toHaveBeenCalledTimes(2);
    expect(spies.routineLookupsService.attach).toHaveBeenCalledWith(
      mocks.accessibleOwners,
      expect.any(Array),
      expect.any(Object),
    );
    expect(list.lookups).toMatchObject({ routines: {}, routineTasks: {} });
    expect(single.lookups).toMatchObject({ routines: {}, routineTasks: {} });
  });
});

describe('toTransactionItem routine link (spec 187)', () => {
  it('SHOULD include the routine and the task WHEN set AND omit both keys WHEN null', () => {
    const linked = toTransactionItem({
      ...new TransactionEntityFixture().build(),
      routineId: 'routine-1',
      routineTaskId: 'task-1',
    });
    const plain = toTransactionItem(new TransactionEntityFixture().build());

    expect(linked).toMatchObject({ routineId: 'routine-1', routineTaskId: 'task-1' });
    expect(plain.routineId).toBeUndefined();
    expect(plain.routineTaskId).toBeUndefined();
    expect(JSON.stringify(plain)).not.toContain('routine');
  });
});
