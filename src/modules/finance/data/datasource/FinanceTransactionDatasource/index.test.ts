import { NotFoundException } from '@nestjs/common';

import { TransactionSource } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, spies } from './index.mocks';

// Spec 085: inside the database transaction only the columns the ledger and the tags need are selected.
const WRITE_SELECT = {
  account_id: true,
  credit_card_id: true,
  id: true,
  invoice_month: true,
  owner: true,
  owner_id: true,
  paid: true,
  type: true,
  value: true,
};
const OWNER = { owner: 'USER', owner_id: mocks.transaction.owner_id };

describe('Method countByAccountId / countByCategoryIds', () => {
  it('SHOULD count the transactions of an account', async () => {
    spies.count.mockResolvedValue(3);

    expect(await setup.countByAccountId('acc-1')).toBe(3);
    expect(spies.count).toHaveBeenCalledWith({ where: { account_id: 'acc-1' } });
  });

  it('SHOULD count the transactions, the installment plans AND the recurrences of ANY of the given categories', async () => {
    spies.count.mockResolvedValue(1);
    spies.planCount.mockResolvedValue(2);
    spies.recurrenceCount.mockResolvedValue(4);

    expect(await setup.countByCategoryIds(['c1', 'c2'])).toBe(7);
    expect(spies.recurrenceCount).toHaveBeenCalledWith({
      where: { category_id: { in: ['c1', 'c2'] } },
    });
    expect(spies.count).toHaveBeenCalledWith({ where: { category_id: { in: ['c1', 'c2'] } } });
    expect(spies.planCount).toHaveBeenCalledWith({ where: { category_id: { in: ['c1', 'c2'] } } });
  });
});

describe('Method create', () => {
  const params = {
    account_id: mocks.transaction.account_id,
    category_id: mocks.transaction.category_id,
    currency: 'BRL' as const,
    date: new Date('2026-10-03T00:00:00.000Z'),
    description: 'Weekly groceries',
    owner: 'USER' as const,
    owner_id: mocks.transaction.owner_id,
    type: 'EXPENSE' as const,
    value: 23490,
  };

  beforeEach(() => {
    spies.findUnique.mockResolvedValue(mocks.transaction);
  });

  it('SHOULD insert the row AND move the ledger of its account in the SAME database transaction', async () => {
    spies.create.mockResolvedValue(mocks.transaction);

    expect(await setup.create(params)).toEqual(mocks.transaction);
    expect(spies.transaction).toHaveBeenCalledTimes(1);
    expect(spies.create).toHaveBeenCalledWith({ data: params, select: WRITE_SELECT });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -23490 } },
      where: { id: mocks.transaction.account_id },
    });
  });

  it('SHOULD refresh the stored invoice totals of the invoice of a card row in the same transaction (spec 090)', async () => {
    spies.create.mockResolvedValue({
      ...mocks.transaction,
      credit_card_id: 'card-1',
      invoice_month: '2026-05',
    });

    await setup.create(params);

    expect(spies.refreshInvoiceTotals).toHaveBeenCalledWith(expect.anything(), [
      { creditCardId: 'card-1', invoiceMonth: '2026-05' },
    ]);
  });

  it('SHOULD read the row with its relations only AFTER the database transaction committed', async () => {
    let committed = false;
    spies.create.mockResolvedValue(mocks.transaction);
    spies.transaction.mockImplementationOnce(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const result = await callback({
          $queryRaw: spies.queryRaw,
          financialAccount: { update: spies.accountUpdate },
          financialInvoicePayment: { findFirst: spies.paymentFindFirst },
          financialTransaction: { create: spies.create },
        });
        committed = true;

        return result;
      },
    );
    spies.findUnique.mockImplementation(async () => {
      expect(committed).toBe(true);

      return mocks.transaction;
    });

    await setup.create(params);

    expect(spies.findUnique).toHaveBeenCalledWith({
      include: mocks.include,
      relationLoadStrategy: 'join',
      where: { id: mocks.transaction.id },
    });
  });

  it('SHOULD NOT move the ledger WHEN the new row is unpaid', async () => {
    spies.create.mockResolvedValue({ ...mocks.transaction, paid: false });

    await setup.create({ ...params, paid: false });

    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD add an INCOME to the ledger', async () => {
    spies.create.mockResolvedValue({ ...mocks.transaction, type: 'INCOME', value: 500 });

    await setup.create({ ...params, type: 'INCOME', value: 500 });

    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 500 } },
      where: { id: mocks.transaction.account_id },
    });
  });

  it('SHOULD propagate a failure of the ledger update so the whole transaction rolls back', async () => {
    spies.create.mockResolvedValue(mocks.transaction);
    spies.accountUpdate.mockRejectedValueOnce(new Error('ledger down'));

    await expect(setup.create(params)).rejects.toThrow('ledger down');
  });

  describe('inbox recording (spec 165)', () => {
    const inboxId = 'inbox-1';
    const inboxParams = {
      ...params,
      inbox_item_id: inboxId,
      recorded_by: 'user-1',
    };

    it('SHOULD lock the item, create the transaction AND mark the item RECORDED in the SAME transaction', async () => {
      const created = { ...mocks.transaction, id: 'tx-1', value: 5000 };

      spies.queryRaw.mockResolvedValue([{ id: inboxId, status: 'OPEN' }]);
      spies.create.mockResolvedValue(created);
      spies.findUnique.mockResolvedValue(created);

      await expect(setup.create(inboxParams)).resolves.toEqual(created);

      const query = spies.queryRaw.mock.calls[0][0];

      expect(query.sql).toContain('finance_inbox_items');
      expect(query.sql).toContain('FOR UPDATE');
      expect(query.values).toEqual([inboxId]);
      expect(spies.create).toHaveBeenCalledWith({
        data: {
          account_id: params.account_id,
          category_id: params.category_id,
          currency: params.currency,
          date: params.date,
          description: params.description,
          owner: params.owner,
          owner_id: params.owner_id,
          type: params.type,
          value: params.value,
        },
        select: WRITE_SELECT,
      });
      expect(spies.inboxUpdate).toHaveBeenCalledWith({
        data: {
          amount: 5000,
          recorded_at: expect.any(Date),
          recorded_by: 'user-1',
          status: 'RECORDED',
          transaction_id: 'tx-1',
        },
        where: { id: inboxId },
      });
      expect(spies.queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        spies.create.mock.invocationCallOrder[0],
      );
      expect(spies.create.mock.invocationCallOrder[0]).toBeLessThan(
        spies.inboxUpdate.mock.invocationCallOrder[0],
      );
    });

    it.each([
      ['the item is missing', []],
      ['the item was already recorded', [{ id: inboxId, status: 'RECORDED' }]],
      ['the item was discarded', [{ id: inboxId, status: 'DISCARDED' }]],
    ])(
      'SHOULD answer 409 INBOX_ITEM_NOT_OPEN AND create no transaction WHEN %s',
      async (_, rows) => {
        spies.queryRaw.mockResolvedValue(rows);

        const error = await setup.create(inboxParams).catch((caught: unknown) => caught);

        expect(error).toMatchObject({
          status: 409,
        });
        expect((error as { getResponse: () => unknown }).getResponse()).toMatchObject({
          code: 'INBOX_ITEM_NOT_OPEN',
          statusCode: 409,
        });
        expect(spies.create).not.toHaveBeenCalled();
        expect(spies.inboxUpdate).not.toHaveBeenCalled();
        expect(spies.findUnique).not.toHaveBeenCalled();
      },
    );

    it('SHOULD propagate a failure of the item update so the transaction is not read after commit', async () => {
      spies.queryRaw.mockResolvedValue([{ id: inboxId, status: 'OPEN' }]);
      spies.create.mockResolvedValue(mocks.transaction);
      spies.inboxUpdate.mockRejectedValueOnce(new Error('inbox down'));

      await expect(setup.create(inboxParams)).rejects.toThrow('inbox down');
      expect(spies.findUnique).not.toHaveBeenCalled();
    });
  });
});

describe('Method delete', () => {
  it('SHOULD lock the row, delete it AND reverse its signed value on the ledger', async () => {
    spies.queryRaw.mockResolvedValue([
      { account_id: 'acc-1', paid: true, ...OWNER, type: 'EXPENSE', value: 1000 },
    ]);
    spies.deleteMany.mockResolvedValue({ count: 1 });

    await expect(setup.delete(mocks.transaction.id)).resolves.toBeUndefined();

    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    expect(spies.findUnique).not.toHaveBeenCalled();
    expect(spies.queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      spies.deleteMany.mock.invocationCallOrder[0],
    );
    expect(spies.deleteMany).toHaveBeenCalledWith({ where: { id: mocks.transaction.id } });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 1000 } },
      where: { id: 'acc-1' },
    });
  });

  it('SHOULD refresh the invoice totals of the stored card invoice (spec 090)', async () => {
    spies.queryRaw.mockResolvedValue([
      {
        account_id: null,
        credit_card_id: 'card-1',
        invoice_month: '2026-05',
        paid: null,
        ...OWNER,
        type: 'EXPENSE',
        value: 1000,
      },
    ]);
    spies.deleteMany.mockResolvedValue({ count: 1 });

    await setup.delete(mocks.transaction.id);

    expect(spies.refreshInvoiceTotals).toHaveBeenCalledWith(expect.anything(), [
      { creditCardId: 'card-1', invoiceMonth: '2026-05' },
    ]);
  });

  it('SHOULD do nothing (idempotent) WHEN the row is already gone', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await expect(setup.delete(mocks.transaction.id)).resolves.toBeUndefined();

    expect(spies.deleteMany).not.toHaveBeenCalled();
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });
});

describe('Method exists', () => {
  it('SHOULD return true / false from a cheap findFirst on (owner, owner_id)', async () => {
    spies.findFirst.mockResolvedValueOnce({ id: 'x' }).mockResolvedValueOnce(null);
    const params = { owner: 'FAMILY' as const, owner_id: 'family-id' };

    expect(await setup.exists(params)).toBe(true);
    expect(await setup.exists(params)).toBe(false);
    expect(spies.findFirst).toHaveBeenCalledWith({
      select: { id: true },
      where: { owner: 'FAMILY', owner_id: 'family-id' },
    });
  });
});

describe('Method findById', () => {
  it('SHOULD return the row with relations, or null WHEN not found', async () => {
    spies.findUnique.mockResolvedValueOnce(mocks.transaction).mockResolvedValueOnce(null);

    expect(await setup.findById(mocks.transaction.id)).toEqual(mocks.transaction);
    expect(await setup.findById('missing')).toBeNull();
    expect(spies.findUnique).toHaveBeenCalledWith({
      include: mocks.include,
      relationLoadStrategy: 'join',
      where: { id: mocks.transaction.id },
    });
  });
});

describe('Method findScalarsById (spec 085)', () => {
  it('SHOULD select the scalar columns and the category system key in ONE join read, or null WHEN not found', async () => {
    spies.findUnique.mockResolvedValueOnce(mocks.transaction).mockResolvedValueOnce(null);

    expect(await setup.findScalarsById(mocks.transaction.id)).toEqual(mocks.transaction);
    expect(await setup.findScalarsById('missing')).toBeNull();
    expect(spies.findUnique).toHaveBeenCalledWith({
      relationLoadStrategy: 'join',
      select: {
        account_id: true,
        amount_estimated: true,
        category: { select: { system_key: true } },
        category_id: true,
        credit_card_id: true,
        currency: true,
        date: true,
        external_lock: true,
        fx_rate: true,
        fx_rate_source: true,
        id: true,
        installment_number: true,
        installment_plan_id: true,
        invoice_month: true,
        occurrence_number: true,
        original_amount: true,
        original_currency: true,
        owner: true,
        owner_id: true,
        paid: true,
        projected: true,
        recurrence_id: true,
        split_id: true,
        stock_purchase_id: true,
        type: true,
      },
      where: { id: mocks.transaction.id },
    });
  });
});

describe('Method findByOwners', () => {
  it('SHOULD query every owner in ONE findMany, sorted by date, created_at and id desc, the default strategy WHEN unbounded', async () => {
    spies.findMany.mockResolvedValue([mocks.transaction]);

    const result = await setup.findByOwners(mocks.owners);

    expect(result).toEqual([mocks.transaction]);
    expect(spies.findMany).toHaveBeenCalledTimes(1);
    expect(spies.findMany.mock.calls[0][0].relationLoadStrategy).toBeUndefined();
    expect(spies.findMany).toHaveBeenCalledWith({
      include: mocks.include,
      orderBy: [
        { date: 'desc' },
        { created_at: 'desc' },
        { split_id: { nulls: 'last', sort: 'desc' } },
        { id: 'desc' },
      ],
      where: {
        AND: [
          { OR: [{ owner: 'USER', owner_id: mocks.owners[0].ownerId }] },
          {
            credit_card_id: null,
            OR: [
              { category: { system_key: null } },
              { category: { system_key: { not: 'INVOICE_PAYMENT' } } },
              { early_payment: { isNot: null } },
            ],
          },
        ],
      },
    });
  });

  it('SHOULD query card purchases WHEN the source is CARD', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.CARD, { invoiceMonth: '2026-10' });

    expect(spies.findMany.mock.calls[0][0].where.AND[1]).toEqual({
      credit_card_id: { not: null },
      invoice_month: '2026-10',
    });
    expect(spies.findMany.mock.calls[0][0].relationLoadStrategy).toBe('join');
  });

  it('SHOULD load the relations with join WHEN the account list has a period', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, {
      from: '2026-10-01',
      to: '2026-10-31',
    });

    expect(spies.findMany.mock.calls[0][0].relationLoadStrategy).toBe('join');
  });
});

describe('Method findByOwners keyset pages (spec 078)', () => {
  const cursor = {
    createdAt: new Date('2026-11-03T10:00:00.000Z'),
    date: new Date('2026-11-03T00:00:00.000Z'),
    id: 'row-2',
  };

  it('SHOULD read limit + 1 rows WHEN a limit is given', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, {
      from: '2026-11-01',
      limit: 2,
      to: '2026-11-30',
    });

    expect(spies.findMany.mock.calls[0][0].take).toBe(3);
  });

  it('SHOULD NOT take WHEN there is no limit (internal readers stay unbounded)', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners);

    expect(spies.findMany.mock.calls[0][0]).not.toHaveProperty('take');
  });

  it('SHOULD add the strictly-after condition on (date, created_at, id) WHEN a cursor is given', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, { cursor, limit: 2 });

    const and = spies.findMany.mock.calls[0][0].where.AND;

    expect(and[and.length - 1]).toEqual({
      OR: [
        { date: { lt: cursor.date } },
        { created_at: { lt: cursor.createdAt }, date: cursor.date },
        { created_at: cursor.createdAt, date: cursor.date, id: { lt: 'row-2' }, split_id: null },
      ],
    });
  });

  it('SHOULD order a split cursor before the rows outside a split (nulls last, spec 119 FR 30)', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, {
      cursor: { ...cursor, splitId: 'split-2' },
      limit: 2,
    });

    const and = spies.findMany.mock.calls[0][0].where.AND;
    const same = { created_at: cursor.createdAt, date: cursor.date };

    expect(and[and.length - 1].OR).toEqual([
      { date: { lt: cursor.date } },
      { created_at: { lt: cursor.createdAt }, date: cursor.date },
      { ...same, split_id: { lt: 'split-2' } },
      { ...same, id: { lt: 'row-2' }, split_id: 'split-2' },
      { ...same, split_id: null },
    ]);
  });

  it('SHOULD extend the page to the end of the split the limit falls in, plus one row after it (spec 119 FR 30)', async () => {
    function part(id: string) {
      return { ...mocks.transaction, id, split_id: 'split-1' };
    }
    const after = { ...mocks.transaction, id: 'after', split_id: null };

    // limit 2 -> take 3: the third row is still a part of the split the second row belongs to.
    spies.findMany
      .mockResolvedValueOnce([part('p-1'), part('p-2'), part('p-3')])
      .mockResolvedValueOnce([part('p-4')])
      .mockResolvedValueOnce([after]);

    const rows = await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, { limit: 2 });

    expect(rows.map((row) => row.id)).toEqual(['p-1', 'p-2', 'p-3', 'p-4', 'after']);
    expect(spies.findMany).toHaveBeenCalledTimes(3);
    expect(spies.findMany.mock.calls[1][0].where.AND).toContainEqual({ split_id: 'split-1' });
    expect(spies.findMany.mock.calls[2][0].take).toBe(1);
  });

  it('SHOULD NOT extend WHEN the extra row is outside the split of the last row', async () => {
    const part = { ...mocks.transaction, id: 'p-1', split_id: 'split-1' };
    const rows = [part, { ...mocks.transaction, id: 'p-2', split_id: null }, mocks.transaction];

    spies.findMany.mockResolvedValueOnce(rows);

    expect(await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, { limit: 2 })).toEqual(
      rows,
    );
    expect(spies.findMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD apply the cursor to card rows too', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.CARD, {
      cursor,
      invoiceMonth: '2026-11',
    });

    const and = spies.findMany.mock.calls[0][0].where.AND;

    expect(and[and.length - 1].OR).toHaveLength(3);
  });
});

describe('Method findProjectedByInvoice (spec 096)', () => {
  it('SHOULD read the projected rows of the invoice, oldest first, with scalars only', async () => {
    spies.findMany.mockResolvedValue([{ id: 'p-1' }]);

    expect(await setup.findProjectedByInvoice('card-1', '2026-10')).toEqual([{ id: 'p-1' }]);
    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      select: { date: true, description: true, id: true, recurrence_id: true, value: true },
      where: { credit_card_id: 'card-1', invoice_month: '2026-10', projected: true },
    });
  });
});

describe('Method findByOwners projected filter (spec 096)', () => {
  it.each([
    [TransactionSource.ACCOUNT, true],
    [TransactionSource.CARD, false],
  ])('SHOULD add the projected condition on %s rows (%s)', async (source, projected) => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, source, { projected });

    expect(spies.findMany.mock.calls[0][0].where.AND).toContainEqual({ projected });
  });
});

describe('Method findByOwners currency filter (spec 103)', () => {
  it.each([TransactionSource.ACCOUNT, TransactionSource.CARD])(
    'SHOULD add the currency condition on %s rows',
    async (source) => {
      spies.findMany.mockResolvedValue([]);

      await setup.findByOwners(mocks.owners, source, { currency: 'USD' });

      expect(spies.findMany.mock.calls[0][0].where.AND).toContainEqual({ currency: 'USD' });
    },
  );

  it('SHOULD keep an accountId of another currency in the same conditions, so it matches no row', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, {
      accountIds: ['usd-account'],
      currency: 'BRL',
    });

    const conditions = spies.findMany.mock.calls[0][0].where.AND;

    expect(conditions).toContainEqual({ account_id: { in: ['usd-account'] } });
    expect(conditions).toContainEqual({ currency: 'BRL' });
  });
});

describe('Method findByOwners kind filter (spec 098)', () => {
  it('SHOULD keep only rows with a transfer on account rows', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, { kind: 'TRANSFER' });

    expect(spies.findMany.mock.calls[0][0].where.AND).toContainEqual({
      transfer_id: { not: null },
    });
  });

  it('SHOULD ignore the kind on card rows (a transfer has no card)', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.CARD, { kind: 'TRANSFER' });

    expect(spies.findMany.mock.calls[0][0].where.AND).not.toContainEqual({
      transfer_id: { not: null },
    });
  });
});

describe('Method findByOwners filters (spec 045)', () => {
  it('SHOULD add one AND condition per filter on account rows', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, {
      accountIds: ['acc-1'],
      categoryIds: ['cat-1'],
      from: '2025-01-01',
      paid: false,
      tagIds: ['tag-1'],
      to: '2025-12-31',
    });

    expect(spies.findMany.mock.calls[0][0].where.AND.slice(2)).toEqual([
      { category_id: { in: ['cat-1'] } },
      { tags: { some: { tag_id: { in: ['tag-1'] } } } },
      { account_id: { in: ['acc-1'] } },
      { paid: false },
      {
        date: {
          gte: new Date('2025-01-01T00:00:00.000Z'),
          lte: new Date('2025-12-31T00:00:00.000Z'),
        },
      },
    ]);
  });

  it('SHOULD bound CARD rows by invoice refs and chosen cards', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.CARD, {
      creditCardIds: ['card-1'],
      invoiceRefs: [{ credit_card_id: 'card-1', invoice_month: '2026-10' }],
    });

    const { AND } = spies.findMany.mock.calls[0][0].where;

    expect(AND[1].credit_card_id).toEqual({ in: ['card-1'] });
    expect(AND[2]).toEqual({ OR: [{ credit_card_id: 'card-1', invoice_month: '2026-10' }] });
  });
});

describe('Method update', () => {
  const lockedRow = [{ account_id: 'acc-1', paid: true, ...OWNER, type: 'EXPENSE', value: 1000 }];

  beforeEach(() => {
    spies.findUnique.mockResolvedValue({ ...mocks.transaction, account_id: 'acc-1', value: 100 });
  });

  it('SHOULD never write the routine columns on an update, so an edited row keeps its link (spec 187)', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow);
    spies.update.mockResolvedValue({ ...mocks.transaction, account_id: 'acc-1', value: 100 });

    await setup.update({ description: 'New', id: mocks.transaction.id, value: 100 });

    const data = spies.update.mock.lastCall?.[0].data as Record<string, unknown>;

    expect(Object.keys(data).filter((key) => key.startsWith('routine'))).toEqual([]);
  });

  it('SHOULD update only the sent columns AND return the row with relations read after the commit', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow);
    spies.update.mockResolvedValue({
      ...mocks.transaction,
      account_id: 'acc-1',
      value: 100,
    });

    const result = await setup.update({ description: 'New', id: mocks.transaction.id, value: 100 });

    expect(result).toEqual({ ...mocks.transaction, account_id: 'acc-1', value: 100 });
    expect(spies.update).toHaveBeenCalledWith({
      data: {
        account_id: undefined,
        category_id: undefined,
        date: undefined,
        description: 'New',
        owner: undefined,
        owner_id: undefined,
        type: undefined,
        value: 100,
      },
      select: WRITE_SELECT,
      where: { id: mocks.transaction.id },
    });
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD write projected false and refresh both invoices WHEN a projected row is confirmed (spec 096)', async () => {
    spies.queryRaw.mockResolvedValue([
      {
        account_id: null,
        credit_card_id: 'card-1',
        invoice_month: '2026-05',
        paid: null,
        ...OWNER,
        type: 'EXPENSE',
        value: 1000,
      },
    ]);
    spies.update.mockResolvedValue({
      ...mocks.transaction,
      account_id: null,
      credit_card_id: 'card-1',
      invoice_month: '2026-06',
      paid: null,
    });

    await setup.update({
      id: mocks.transaction.id,
      invoice_month: '2026-06',
      projected: false,
      value: 990,
    });

    expect(spies.update.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ invoice_month: '2026-06', projected: false, value: 990 }),
    );
    expect(spies.refreshInvoiceTotals).toHaveBeenCalledWith(expect.anything(), [
      { creditCardId: 'card-1', invoiceMonth: '2026-05' },
      { creditCardId: 'card-1', invoiceMonth: '2026-06' },
    ]);
  });

  it('SHOULD refresh the invoice totals of BOTH the stored and the new invoice WHEN a card row moves (spec 090)', async () => {
    spies.queryRaw.mockResolvedValue([
      {
        account_id: null,
        credit_card_id: 'card-1',
        invoice_month: '2026-05',
        paid: null,
        ...OWNER,
        type: 'EXPENSE',
        value: 1000,
      },
    ]);
    spies.update.mockResolvedValue({
      ...mocks.transaction,
      account_id: null,
      credit_card_id: 'card-2',
      invoice_month: '2026-06',
      paid: null,
    });

    await setup.update({ id: mocks.transaction.id, invoice_month: '2026-06' });

    expect(spies.refreshInvoiceTotals).toHaveBeenCalledWith(expect.anything(), [
      { creditCardId: 'card-1', invoiceMonth: '2026-05' },
      { creditCardId: 'card-2', invoiceMonth: '2026-06' },
    ]);
  });

  it('SHOULD lock the stored row BEFORE updating AND compute the delta from the LOCKED row (not from an earlier read)', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow); // another request already changed it to 1000
    spies.update.mockResolvedValue({
      ...mocks.transaction,
      account_id: 'acc-1',
      type: 'EXPENSE',
      value: 1500,
    });

    await setup.update({ id: mocks.transaction.id, value: 1500 });

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('FOR UPDATE');
    expect(spies.queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      spies.update.mock.invocationCallOrder[0],
    );
    expect(spies.accountUpdate).toHaveBeenCalledTimes(1);
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -500 } },
      where: { id: 'acc-1' },
    });
  });

  it('SHOULD reverse the old account AND apply the new one WHEN the account changes (ascending id order)', async () => {
    spies.queryRaw.mockResolvedValue([
      { account_id: 'acc-b', paid: true, ...OWNER, type: 'EXPENSE', value: 200 },
    ]);
    spies.update.mockResolvedValue({
      ...mocks.transaction,
      account_id: 'acc-a',
      type: 'EXPENSE',
      value: 200,
    });

    await setup.update({ account_id: 'acc-a', id: mocks.transaction.id });

    expect(spies.accountUpdate).toHaveBeenNthCalledWith(1, {
      data: { ledger_balance: { increment: -200 } },
      where: { id: 'acc-a' },
    });
    expect(spies.accountUpdate).toHaveBeenNthCalledWith(2, {
      data: { ledger_balance: { increment: 200 } },
      where: { id: 'acc-b' },
    });
  });

  it('SHOULD not touch any account WHEN the effect on the ledger is unchanged (description only)', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow);
    spies.update.mockResolvedValue({
      ...mocks.transaction,
      account_id: 'acc-1',
      type: 'EXPENSE',
      value: 1000,
    });

    await setup.update({ description: 'Renamed', id: mocks.transaction.id });

    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD throw NotFound WHEN the row vanished between the commit and the read of the response', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow);
    spies.update.mockResolvedValue({ ...mocks.transaction, account_id: 'acc-1' });
    spies.findUnique.mockResolvedValue(null);

    await expect(setup.update({ id: mocks.transaction.id, value: 1000 })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('SHOULD lock the card the row moves to together with its stored card, in the same statement as the row', async () => {
    spies.queryRaw.mockResolvedValue([
      { ...lockedRow[0], account_id: null, credit_card_id: 'card-a', invoice_month: '2026-10' },
    ]);
    spies.paymentFindFirst.mockResolvedValue(null);
    spies.update.mockResolvedValue({ ...mocks.transaction, account_id: null });

    await setup.update({
      credit_card_id: 'card-b',
      id: mocks.transaction.id,
      invoice_month: '2026-11',
    });

    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    expect(spies.queryRaw.mock.calls[0][0].values).toEqual([
      mocks.transaction.id,
      'card-b',
      mocks.transaction.id,
    ]);
    expect(spies.paymentFindFirst).toHaveBeenCalledTimes(2);
    expect(spies.findUnique).toHaveBeenCalledTimes(1);
  });

  it('SHOULD throw NotFound AND write nothing WHEN the row vanished before the lock', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await expect(setup.update({ id: mocks.transaction.id, value: 1 })).rejects.toThrow(
      NotFoundException,
    );
    expect(spies.update).not.toHaveBeenCalled();
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });
});

describe('Card purchases', () => {
  const cardParams = {
    account_id: null,
    category_id: mocks.transaction.category_id,
    credit_card_id: 'card-1',
    currency: 'BRL' as const,
    date: new Date('2026-10-03T00:00:00.000Z'),
    description: 'Market',
    invoice_month: '2026-10',
    owner: 'USER' as const,
    owner_id: mocks.transaction.owner_id,
    type: 'EXPENSE' as const,
    value: 1000,
  };

  it('SHOULD lock the card, create the row and NOT touch any account ledger', async () => {
    spies.paymentFindFirst.mockResolvedValue(null);
    spies.findUnique.mockResolvedValue({ ...mocks.transaction, account_id: null });
    spies.create.mockResolvedValue({ ...mocks.transaction, account_id: null });

    await setup.create(cardParams);

    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD reject with 422 WHEN the invoice already has a payment', async () => {
    spies.paymentFindFirst.mockResolvedValue({ id: 'payment-1' });

    await expect(setup.create(cardParams)).rejects.toThrow('Invoice is paid');
    expect(spies.create).not.toHaveBeenCalled();
  });

  it('SHOULD refuse to delete a purchase of a paid invoice', async () => {
    spies.queryRaw.mockResolvedValueOnce([
      {
        account_id: null,
        credit_card_id: 'card-1',
        invoice_month: '2026-10',
        ...OWNER,
        type: 'EXPENSE',
        value: 1000,
      },
    ]);
    spies.paymentFindFirst.mockResolvedValue({ id: 'payment-1' });

    await expect(setup.delete('tx-1')).rejects.toThrow('Invoice is paid');
    expect(spies.deleteMany).not.toHaveBeenCalled();
  });

  it('SHOULD read the NET of each invoice (purchases minus credits) AND the early payments from the stored totals', async () => {
    spies.invoiceTotalsFindMany.mockResolvedValue([
      {
        credit_card_id: 'card-1',
        early_paid: 600,
        expense: 1000,
        income: 700,
        invoice_month: '2026-10',
        projected_amount: 250,
        projected_count: 2,
      },
    ]);

    expect(await setup.findInvoiceTotals(['card-1'])).toEqual([
      {
        amount: 300,
        credit_card_id: 'card-1',
        early_paid: 600,
        invoice_month: '2026-10',
        projected_amount: 250,
        projected_count: 2,
      },
    ]);
    expect(await setup.findInvoiceTotals([])).toEqual([]);
    expect(spies.invoiceTotalsFindMany).toHaveBeenCalledTimes(1);
    expect(spies.groupBy).not.toHaveBeenCalled();
  });

  it('SHOULD return no purchases without keys AND count by card', async () => {
    expect(await setup.findCardPurchases([])).toEqual([]);
    spies.count.mockResolvedValue(2);
    expect(await setup.countByCreditCardId('card-1')).toBe(2);
  });

  it('SHOULD read the purchases of the invoices in ONE joined query with a stable order', async () => {
    spies.findMany.mockResolvedValue([mocks.transaction]);

    const keys = [{ credit_card_id: 'card-1', invoice_month: '2026-10' }];

    expect(await setup.findCardPurchases(keys)).toEqual([mocks.transaction]);
    expect(spies.findMany).toHaveBeenCalledWith({
      include: mocks.include,
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: { OR: keys },
    });
  });
});

describe('search in SQL (spec 084)', () => {
  const search = { amountMax: 3879, amountMin: 3870, categoryIds: ['cat-1'], text: '50%_off' };
  function rawValues(): unknown[] {
    return spies.queryRaw.mock.calls[0][0].values;
  }

  it('SHOULD find the matching ids with bound parameters AND load only them with the usual filters, order and page', async () => {
    spies.queryRaw.mockResolvedValue([{ id: 'row-1' }, { id: 'row-2' }]);
    spies.findMany.mockResolvedValue([mocks.transaction]);

    const result = await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, {
      from: '2026-10-01',
      limit: 200,
      search,
      to: '2026-10-31',
    });

    expect(result).toEqual([mocks.transaction]);
    expect(rawValues()).toEqual(
      expect.arrayContaining(['%50\\%\\_off%', 'cat-1', 3870, 3879, '2026-10-01', '2026-10-31']),
    );
    expect(spies.queryRaw.mock.calls[0][0].sql).not.toContain('50%_off');
    const call = spies.findMany.mock.calls[0][0];

    expect(call.where.AND).toContainEqual({ id: { in: ['row-1', 'row-2'] } });
    expect(call.take).toBe(201);
    expect(call.orderBy).toEqual([
      { date: 'desc' },
      { created_at: 'desc' },
      { split_id: { nulls: 'last', sort: 'desc' } },
      { id: 'desc' },
    ]);
    expect(call.relationLoadStrategy).toBe('join');
  });

  it('SHOULD return [] WITHOUT loading rows WHEN no id matches', async () => {
    spies.queryRaw.mockResolvedValue([]);

    expect(await setup.findByOwners(mocks.owners, TransactionSource.ACCOUNT, { search })).toEqual(
      [],
    );
    expect(spies.findMany).not.toHaveBeenCalled();
  });

  it('SHOULD leave out the category and amount matchers WHEN the terms have none', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.findByOwners(mocks.owners, TransactionSource.CARD, {
      invoiceMonth: '2026-10',
      search: { categoryIds: [], text: 'mercado' },
    });

    const { sql } = spies.queryRaw.mock.calls[0][0];

    expect(sql).not.toContain('"category_id" IN');
    expect(sql).not.toContain('BETWEEN');
    expect(rawValues()).toContain('2026-10');
  });

  it('SHOULD search the purchases of the invoice keys', async () => {
    spies.queryRaw.mockResolvedValue([{ id: 'row-1' }]);
    spies.findMany.mockResolvedValue([mocks.transaction]);
    const keys = [{ credit_card_id: 'card-1', invoice_month: '2026-10' }];

    expect(await setup.findCardPurchases(keys, search)).toEqual([mocks.transaction]);
    expect(rawValues()).toEqual(expect.arrayContaining(['card-1', '2026-10']));
    expect(spies.findMany).toHaveBeenCalledWith({
      include: mocks.include,
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: { AND: [{ OR: keys }, { id: { in: ['row-1'] } }] },
    });
  });

  it('SHOULD return no purchases WHEN the search matches none', async () => {
    spies.queryRaw.mockResolvedValue([]);

    expect(
      await setup.findCardPurchases(
        [{ credit_card_id: 'card-1', invoice_month: '2026-10' }],
        search,
      ),
    ).toEqual([]);
    expect(spies.findMany).not.toHaveBeenCalled();
  });
});

describe('Method update on a paid invoice (spec 030 FR 16)', () => {
  const lockedRow = [
    {
      account_id: null,
      credit_card_id: 'card-1',
      invoice_month: '2026-10',
      ...OWNER,
      type: 'EXPENSE',
      value: 1000,
    },
  ];

  beforeEach(() => {
    spies.findUnique.mockResolvedValue(mocks.transaction);
  });

  it('SHOULD allow description and category WITHOUT looking at the payments', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow);
    spies.paymentFindFirst.mockResolvedValue({ id: 'payment-1' });
    spies.update.mockResolvedValue(mocks.transaction);

    await setup.update({ category_id: 'cat-2', description: 'New', id: mocks.transaction.id });

    expect(spies.paymentFindFirst).not.toHaveBeenCalled();
    expect(spies.update).toHaveBeenCalledTimes(1);
  });

  it('SHOULD allow the notes WITHOUT looking at the payments (spec 059 FR 5)', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow);
    spies.paymentFindFirst.mockResolvedValue({ id: 'payment-1' });
    spies.update.mockResolvedValue(mocks.transaction);

    await setup.update({ id: mocks.transaction.id, notes: 'Reembolso' });

    expect(spies.paymentFindFirst).not.toHaveBeenCalled();
    expect(spies.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ notes: 'Reembolso' }) }),
    );
  });

  it('SHOULD refuse a value change (422)', async () => {
    spies.queryRaw.mockResolvedValue(lockedRow);
    spies.paymentFindFirst.mockResolvedValue({ id: 'payment-1' });

    await expect(setup.update({ id: mocks.transaction.id, value: 5 })).rejects.toThrow(
      'Invoice is paid',
    );
    expect(spies.update).not.toHaveBeenCalled();
  });
});

describe('tags (spec 043)', () => {
  const createParams = {
    account_id: mocks.transaction.account_id,
    category_id: mocks.transaction.category_id,
    currency: 'BRL' as const,
    date: new Date('2026-10-03T00:00:00.000Z'),
    description: 'Weekly groceries',
    owner: 'USER' as const,
    owner_id: mocks.transaction.owner_id,
    type: 'EXPENSE' as const,
    value: 23490,
  };
  const withTags = { ...mocks.transaction, tags: [{ tag: { id: 'tag-1', name: 'fixo' } }] };

  it('SHOULD resolve the names in the owner, link them AND return the row with its tags on create', async () => {
    spies.create.mockResolvedValue(mocks.transaction);
    spies.findUnique.mockResolvedValue(withTags);
    spies.findMany.mockResolvedValue([mocks.transaction.id].map((id) => ({ id })));
    spies.tagFindMany.mockResolvedValue([{ all_scopes: false, id: 'tag-1', name: 'Fixo' }]);
    spies.tagCreate.mockResolvedValue({ id: 'tag-2' });

    const result = await setup.create({ ...createParams, tag_names: ['fixo', 'novo'] });

    expect(spies.create).toHaveBeenCalledWith({ data: createParams, select: WRITE_SELECT });
    expect(spies.tagLinkCreateMany).toHaveBeenCalledWith({
      data: [
        { position: 0, tag_id: 'tag-1', transaction_id: mocks.transaction.id },
        { position: 1, tag_id: 'tag-2', transaction_id: mocks.transaction.id },
      ],
    });
    expect(result).toBe(withTags);
  });

  it('SHOULD skip the tag work WHEN no names are sent on create', async () => {
    spies.create.mockResolvedValue(mocks.transaction);
    spies.findUnique.mockResolvedValue(mocks.transaction);

    expect(await setup.create({ ...createParams, tag_names: [] })).toBe(mocks.transaction);
    expect(spies.tagLinkCreateMany).not.toHaveBeenCalled();
  });

  describe('update', () => {
    const lockedRow = [{ account_id: 'acc-1', paid: true, ...OWNER, type: 'EXPENSE', value: 1000 }];

    beforeEach(() => {
      spies.queryRaw.mockResolvedValue(lockedRow);
      spies.update.mockResolvedValue({ ...mocks.transaction, account_id: 'acc-1' });
      spies.findMany.mockResolvedValue([{ id: mocks.transaction.id }]);
      spies.findUnique.mockResolvedValue(withTags);
    });

    it('SHOULD replace the tags WHEN names are sent (and remove all for [])', async () => {
      spies.tagFindMany.mockResolvedValue([{ all_scopes: false, id: 'tag-1', name: 'fixo' }]);

      expect(await setup.update({ id: mocks.transaction.id, tag_names: ['fixo'] })).toBe(withTags);
      expect(spies.tagLinkCreateMany).toHaveBeenCalledWith({
        data: [{ position: 0, tag_id: 'tag-1', transaction_id: mocks.transaction.id }],
      });

      await setup.update({ id: mocks.transaction.id, tag_names: [] });

      expect(spies.tagLinkDeleteMany).toHaveBeenLastCalledWith({
        where: { transaction_id: { in: [mocks.transaction.id] } },
      });
    });

    it('SHOULD leave the tags alone WHEN no names are sent and the owner is the same', async () => {
      const result = await setup.update({ id: mocks.transaction.id, value: 5 });

      expect(result).toBe(withTags);
      expect(spies.tagLinkCreateMany).not.toHaveBeenCalled();
      expect(spies.tagLinkFindMany).not.toHaveBeenCalled();
    });

    it('SHOULD re-resolve the current tag names in the NEW owner WHEN the owner changes', async () => {
      spies.queryRaw.mockResolvedValue([{ ...lockedRow[0], owner: 'USER', owner_id: 'owner-a' }]);
      spies.update.mockResolvedValue({
        ...mocks.transaction,
        account_id: 'acc-1',
        owner: 'FAMILY',
        owner_id: 'family-1',
      });
      spies.tagLinkFindMany.mockResolvedValue([{ tag: { name: 'viagem' } }]);
      spies.tagCreate.mockResolvedValue({ id: 'tag-family' });

      await setup.update({ id: mocks.transaction.id, owner: 'FAMILY', owner_id: 'family-1' });

      expect(spies.tagCreate).toHaveBeenCalledWith({
        data: { creator_id: 'family-1', name: 'viagem', owner: 'FAMILY', owner_id: 'family-1' },
        select: { id: true },
      });
      expect(spies.tagLinkCreateMany).toHaveBeenCalledWith({
        data: [{ position: 0, tag_id: 'tag-family', transaction_id: mocks.transaction.id }],
      });
    });
  });
});

describe('Method sumDashboardRows (spec 046)', () => {
  const params = {
    by_tag: false,
    currency: 'BRL' as const,
    from: '2026-10-01',
    invoice_refs: [{ credit_card_id: 'card-1', invoice_month: '2026-10' }],
    owners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
    to: '2026-10-31',
  };
  function sqlOf(call: number): string {
    return spies.queryRaw.mock.calls[call][0].sql as string;
  }

  it('SHOULD return nothing without owners AND not query', async () => {
    expect(await setup.sumDashboardRows({ ...params, owners: [] })).toEqual([]);
    expect(spies.queryRaw).not.toHaveBeenCalled();
  });

  it('SHOULD group in SQL, leave the money-moving system categories out AND convert the sums', async () => {
    spies.queryRaw.mockResolvedValue([
      {
        amount: BigInt(1500),
        category_id: 'cat-1',
        count: BigInt(2),
        credit_card_id: null,
        date: '2026-10-03',
        invoice_month: null,
        paid: true,
        tag_id: null,
        type: 'EXPENSE',
      },
    ]);

    const rows = await setup.sumDashboardRows(params);

    expect(rows).toEqual([expect.objectContaining({ amount: 1500, count: 2 })]);
    expect(sqlOf(0)).toContain('GROUP BY');
    expect(sqlOf(0)).toContain('"system_key"::text NOT IN');
    expect(sqlOf(0)).toContain('c."exclude_from_totals" = false');
    expect(sqlOf(0)).toContain('"currency" =');
    expect(sqlOf(0)).not.toContain('financial_transaction_tags');
  });

  it('SHOULD select and group by the projected flag (spec 096)', async () => {
    spies.queryRaw.mockResolvedValue([
      {
        amount: BigInt(700),
        category_id: 'cat-1',
        count: BigInt(1),
        credit_card_id: 'card-1',
        date: null,
        invoice_month: '2026-10',
        paid: null,
        projected: true,
        tag_id: null,
        type: 'EXPENSE',
      },
    ]);

    const rows = await setup.sumDashboardRows(params);

    expect(rows).toEqual([expect.objectContaining({ amount: 700, projected: true })]);
    expect(sqlOf(0)).toContain('t."projected"');
    expect(sqlOf(0)).toContain('GROUP BY 1, 2, 3, 4, 5, 6, 7, 8');
  });

  it('SHOULD join the tags only by tag AND apply the filters', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.sumDashboardRows({
      ...params,
      account_ids: ['acc-1'],
      by_tag: true,
      category_ids: ['cat-1'],
      credit_card_ids: ['card-1'],
      q: '100%',
      tag_ids: ['tag-1'],
    });

    const sql = sqlOf(0);

    expect(sql).toContain('LEFT JOIN "financial_transaction_tags"');
    expect(sql).toContain('"account_id" IN');
    expect(sql).toContain('"credit_card_id" IN');
    expect(sql).toContain('"category_id" IN');
    expect(sql).toContain('EXISTS');
    expect(sql).toContain('ILIKE');
  });

  it('SHOULD match the notes, the categories and the amount range, escaping LIKE wildcards (spec 059)', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.sumDashboardRows({
      ...params,
      amount_max: 3879,
      amount_min: 3870,
      q: ' 50%_\\ ',
      search_category_ids: ['cat-9'],
    });

    const call = spies.queryRaw.mock.calls[0][0];

    expect(call.sql).toContain('COALESCE(t."notes", \'\')');
    expect(call.sql).toContain('ABS(t."value") BETWEEN');
    expect(call.sql).toContain('t."category_id" IN');
    expect(call.values).toEqual(expect.arrayContaining(['%50\\%\\_\\\\%', 'cat-9', 3870, 3879]));
  });

  it('SHOULD stop counting a source from its archive day, inside the same grouped query (spec 052)', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.sumDashboardRows(params);

    const sql = sqlOf(0);

    expect(sql).toContain('LEFT JOIN "financial_accounts" a ON a."id" = t."account_id"');
    expect(sql).toContain('LEFT JOIN "financial_credit_cards" cc ON cc."id" = t."credit_card_id"');
    expect(sql).toContain('"archived_at"');
    expect(sql).toContain("AT TIME ZONE 'America/Sao_Paulo'");
    expect(sql).toContain('t."date" <');
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD skip the card rows when no invoice counts', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.sumDashboardRows({ ...params, invoice_refs: [] });

    expect(sqlOf(0)).not.toContain('"credit_card_id" IS NOT NULL');
  });

  it('SHOULD read only card rows for the CARD source AND only account rows for ACCOUNT', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.sumDashboardRows({ ...params, source: 'CARD' as never });
    await setup.sumDashboardRows({ ...params, source: 'ACCOUNT' as never });

    expect(sqlOf(0)).not.toContain('"credit_card_id" IS NULL AND');
    expect(sqlOf(1)).not.toContain('"credit_card_id" IS NOT NULL');
  });
});

describe('Method countForExport / findForExport (spec 047)', () => {
  const params = {
    from: '2026-01-01',
    owners: mocks.owners,
    to: '2026-12-31',
  };

  it('SHOULD bound every row by its own date and the owners, with no account or card list', async () => {
    spies.count.mockResolvedValueOnce(4);

    expect(await setup.countForExport(params)).toBe(4);
    expect(spies.count).toHaveBeenCalledWith({
      where: {
        AND: [
          { OR: [{ owner: 'USER', owner_id: mocks.owners[0].ownerId }] },
          {
            date: {
              gte: new Date('2026-01-01T00:00:00.000Z'),
              lte: new Date('2026-12-31T00:00:00.000Z'),
            },
          },
          { projected: false },
        ],
      },
    });
  });

  it('SHOULD leave projected rows out of the export (spec 096)', async () => {
    await setup.findForExport(params);

    expect(spies.findMany.mock.calls[0][0].where.AND).toContainEqual({ projected: false });
  });

  it('SHOULD add the trip of the export filter AND join the trip name (spec 144 rule 21)', async () => {
    spies.findMany.mockResolvedValueOnce([]);

    await setup.findForExport({ ...params, trip_id: 'trip-1' });

    expect(spies.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: expect.arrayContaining([{ trip_id: 'trip-1' }]) },
      }),
    );
  });

  it('SHOULD match a row of a chosen account OR card, ordered by date then creation', async () => {
    await setup.findForExport({ ...params, account_ids: ['a1'], credit_card_ids: ['c1'] });

    expect(spies.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: { ...mocks.include, trip: { select: { name: true } } },
        orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
        where: {
          AND: expect.arrayContaining([
            { OR: [{ account_id: { in: ['a1'] } }, { credit_card_id: { in: ['c1'] } }] },
          ]),
        },
      }),
    );
    expect(spies.findMany.mock.calls[0][0]).not.toHaveProperty('relationLoadStrategy');
  });
});

describe('Method findDuplicateCandidates (spec 047)', () => {
  it('SHOULD read the owner rows of the date range of the file', async () => {
    await setup.findDuplicateCandidates({
      from: '2026-10-01',
      owner: 'USER',
      owner_id: 'o1',
      to: '2026-10-31',
    });

    expect(spies.findMany).toHaveBeenCalledWith({
      select: {
        account_id: true,
        credit_card_id: true,
        date: true,
        description: true,
        type: true,
        value: true,
      },
      where: {
        date: {
          gte: new Date('2026-10-01T00:00:00.000Z'),
          lte: new Date('2026-10-31T00:00:00.000Z'),
        },
        owner: 'USER',
        owner_id: 'o1',
      },
    });
  });
});

describe('Method createMany (spec 047)', () => {
  function row(overrides: Record<string, unknown>) {
    return {
      account_id: 'acc-b',
      category_id: 'cat',
      credit_card_id: null,
      currency: 'BRL' as const,
      date: new Date('2026-10-02T00:00:00.000Z'),
      description: 'x',
      invoice_month: null,
      owner: 'USER' as const,
      owner_id: 'o1',
      paid: true,
      type: 'EXPENSE' as const,
      value: 100,
      ...overrides,
    };
  }

  it('SHOULD return 0 without opening a transaction for no rows', async () => {
    expect(await setup.createMany([])).toBe(0);
    expect(spies.transaction).not.toHaveBeenCalled();
  });

  it('SHOULD update the ledger of an import of 500 rows with ONE statement (spec 086)', async () => {
    spies.createManyAndReturn.mockImplementationOnce(async ({ data }) => data);

    await setup.createMany(Array.from({ length: 500 }, () => row({ value: 10 })));

    expect(spies.accountUpdate).toHaveBeenCalledTimes(1);
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -5000 } },
      where: { id: 'acc-b' },
    });
  });

  it('SHOULD refresh the invoice totals of every card invoice of the file with ONE call (spec 090)', async () => {
    spies.paymentFindFirst.mockResolvedValue(null);
    spies.createManyAndReturn.mockImplementationOnce(async ({ data }) => data);

    await setup.createMany([
      row({ account_id: null, credit_card_id: 'card-1', invoice_month: '2026-06', paid: null }),
      row({ account_id: null, credit_card_id: 'card-1', invoice_month: '2026-06', paid: null }),
      row({ account_id: null, credit_card_id: 'card-1', invoice_month: '2026-05', paid: null }),
      row({}),
    ]);

    expect(spies.refreshInvoiceTotals).toHaveBeenCalledTimes(1);
    expect(spies.refreshInvoiceTotals).toHaveBeenCalledWith(expect.anything(), [
      { creditCardId: 'card-1', invoiceMonth: '2026-05' },
      { creditCardId: 'card-1', invoiceMonth: '2026-06' },
    ]);
  });

  it('SHOULD NOT touch an account whose rows net to zero (spec 086)', async () => {
    spies.createManyAndReturn.mockImplementationOnce(async ({ data }) => data);

    await setup.createMany([row({ value: 100 }), row({ type: 'INCOME', value: 100 })]);

    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD write all rows, sum the ledger per account in id order, and skip unpaid rows', async () => {
    spies.createManyAndReturn.mockImplementationOnce(async ({ data }) => data);

    const created = await setup.createMany([
      row({ value: 100 }),
      row({ type: 'INCOME', value: 50 }),
      row({ account_id: 'acc-a', value: 30 }),
      row({ account_id: 'acc-a', paid: false, value: 999 }),
    ]);

    expect(created).toBe(4);
    expect(spies.createManyAndReturn).toHaveBeenCalledTimes(1);
    expect(spies.accountUpdate.mock.calls).toEqual([
      [{ data: { ledger_balance: { increment: -30 } }, where: { id: 'acc-a' } }],
      [{ data: { ledger_balance: { increment: -50 } }, where: { id: 'acc-b' } }],
    ]);
  });

  it('SHOULD lock the cards and refuse a paid invoice, writing nothing', async () => {
    spies.paymentFindFirst.mockResolvedValueOnce({ id: 'payment' });

    await expect(
      setup.createMany([
        row({ account_id: null, credit_card_id: 'card-1', invoice_month: '2026-11', paid: null }),
      ]),
    ).rejects.toThrow('Invoice is paid');
    expect(spies.createManyAndReturn).not.toHaveBeenCalled();
  });

  it('SHOULD resolve the tags in the owner of each row', async () => {
    spies.createManyAndReturn.mockImplementationOnce(async ({ data }) => data);
    spies.tagCreate.mockResolvedValue({ id: 'tag-x' });

    await setup.createMany([
      row({ tag_names: ['a'] }),
      row({ owner: 'FAMILY', owner_id: 'f1', tag_names: ['a'] }),
    ]);

    expect(spies.tagCreate).toHaveBeenCalledTimes(2);
    expect(spies.tagCreate.mock.calls.map(([call]) => call.data.owner)).toEqual(['USER', 'FAMILY']);
  });

  it('SHOULD resolve each tag name once and link them to their rows in order', async () => {
    spies.createManyAndReturn.mockImplementationOnce(async ({ data }) => data);
    spies.tagFindMany.mockResolvedValueOnce([{ all_scopes: false, id: 'tag-fixo', name: 'Fixo' }]);
    spies.tagCreate.mockResolvedValueOnce({ id: 'tag-novo' });

    await setup.createMany([
      row({ tag_names: ['fixo', 'novo'] }),
      row({ tag_names: ['NOVO'] }),
      row({}),
    ]);

    expect(spies.tagCreate).toHaveBeenCalledTimes(1);
    const links = spies.tagLinkCreateMany.mock.calls[0][0].data;

    expect(links).toHaveLength(3);
    expect(
      links.map((link: { position: number; tag_id: string }) => [link.tag_id, link.position]),
    ).toEqual([
      ['tag-fixo', 0],
      ['tag-novo', 1],
      ['tag-novo', 0],
    ]);
  });
});

describe('Method findUnpaidAccountRows (spec 082)', () => {
  it('SHOULD select scalars only, unpaid, up to the date, without totals-excluded categories', async () => {
    spies.findMany.mockResolvedValue([mocks.transaction]);

    const result = await setup.findUnpaidAccountRows(mocks.owners, '2026-11-19');

    expect(result).toEqual([mocks.transaction]);
    expect(spies.findMany).toHaveBeenCalledTimes(1);
    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ date: 'desc' }, { created_at: 'desc' }, { id: 'desc' }],
      select: {
        account_id: true,
        category_id: true,
        currency: true,
        date: true,
        description: true,
        id: true,
        occurrence_number: true,
        owner: true,
        owner_id: true,
        recurrence_id: true,
        split: { select: { description: true } },
        split_id: true,
        type: true,
        value: true,
      },
      where: {
        AND: [
          { OR: [{ owner: 'USER', owner_id: mocks.owners[0].ownerId }] },
          {
            credit_card_id: null,
            OR: [
              { category: { system_key: null } },
              { category: { system_key: { not: 'INVOICE_PAYMENT' } } },
              { early_payment: { isNot: null } },
            ],
          },
          {
            category: { exclude_from_totals: false },
            date: { lte: new Date('2026-11-19T00:00:00.000Z') },
            paid: false,
          },
        ],
      },
    });
    expect(spies.findMany.mock.calls[0][0].include).toBeUndefined();
  });
});

describe('Method countCardPurchases (spec 082)', () => {
  it('SHOULD group the rows by card and invoice month in ONE query', async () => {
    spies.queryRaw.mockResolvedValue([
      { count: 3, credit_card_id: 'card-1', invoice_month: '2026-11' },
    ]);

    const keys = [{ credit_card_id: 'card-1', invoice_month: '2026-11' }];

    expect(await setup.countCardPurchases(keys)).toEqual([
      { count: 3, credit_card_id: 'card-1', invoice_month: '2026-11' },
    ]);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    // Spec 119 FR 36: a split counts as ONE purchase.
    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('COUNT(DISTINCT COALESCE(t."split_id"');
  });

  it('SHOULD NOT query WHEN there are no keys', async () => {
    expect(await setup.countCardPurchases([])).toEqual([]);
    expect(spies.queryRaw).not.toHaveBeenCalled();
  });
});

describe('Method findDescriptionDictionary (spec 129)', () => {
  const params = {
    from: '2025-12-01',
    limit: 1000,
    owners: [{ archived: false, owner: 'USER', ownerId: 'user-1' }],
    to: '2026-11-30',
    today: '2026-11-30',
  } as unknown as Parameters<typeof setup.findDescriptionDictionary>[0];

  it('SHOULD read the grouped rows in ONE query', async () => {
    const record = { count: 3, description: 'Uber', fixed_amount: 1500, tag_ids: null };

    spies.queryRaw.mockResolvedValue([record]);

    expect(await setup.findDescriptionDictionary(params)).toEqual([record]);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it.each([
    'c."system_key" IS NULL',
    't."projected" = false',
    't."transfer_id" IS NULL',
    't."split_id" IS NULL',
    't."stock_purchase_id" IS NULL',
    't."external_lock" IS NULL',
    '"investment_operations"',
    '"investment_incomes"',
    'immutable_unaccent(trim(t."description"))',
    'rn" <= 3',
    'LIMIT',
  ])('SHOULD apply the rule %s in SQL', async (fragment) => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.findDescriptionDictionary(params);

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain(fragment);
  });

  it('SHOULD NOT query WHEN there are no owners', async () => {
    expect(await setup.findDescriptionDictionary({ ...params, owners: [] })).toEqual([]);
    expect(spies.queryRaw).not.toHaveBeenCalled();
  });
});
