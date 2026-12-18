import { TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, spies } from './index.mocks';

describe('counts', () => {
  it('SHOULD delegate countByAccountId and countByCategoryIds', async () => {
    expect(await setup.countByAccountId('acc')).toBe(2);
    expect(await setup.countByCategoryIds(['c1'])).toBe(0);
    expect(mocks.transactionDatasource.countByAccountId).toHaveBeenCalledWith('acc');
    expect(mocks.transactionDatasource.countByCategoryIds).toHaveBeenCalledWith(['c1']);
  });
});

describe('createTransaction', () => {
  it('SHOULD translate to columns, turn the YYYY-MM-DD date into a UTC-midnight Date AND map the result', async () => {
    const result = await setup.createTransaction({
      accountId: 'acc',
      categoryId: 'cat',
      currency: 'BRL' as const,
      date: '2026-10-03',
      description: 'Lunch',
      owner: OwnerType.USER,
      ownerId: 'owner',
      type: TransactionType.EXPENSE,
      value: 4550,
    });

    expect(mocks.transactionDatasource.create).toHaveBeenCalledWith({
      account_id: 'acc',
      category_id: 'cat',
      currency: 'BRL' as const,
      date: new Date('2026-10-03T00:00:00.000Z'),
      description: 'Lunch',
      owner: 'USER',
      owner_id: 'owner',
      type: 'EXPENSE',
      value: 4550,
    });
    expect(spies.mapper.toDomain).toHaveBeenCalledWith(mocks.transactionPersistence);
    expect(result).toBe(mocks.transactionEntity);
  });

  it('SHOULD forward the inbox item and the recorder of an inbox create (spec 165)', async () => {
    await setup.createTransaction({
      accountId: 'acc',
      categoryId: 'cat',
      currency: 'BRL' as const,
      date: '2026-10-03',
      description: 'Lunch',
      inboxItemId: 'inbox-1',
      owner: OwnerType.USER,
      ownerId: 'owner',
      recordedBy: 'user-1',
      type: TransactionType.EXPENSE,
      value: 4550,
    });

    expect(mocks.transactionDatasource.create).toHaveBeenCalledWith(
      expect.objectContaining({ inbox_item_id: 'inbox-1', recorded_by: 'user-1' }),
    );
  });
});

describe('deleteTransaction / existsByOwner', () => {
  it('SHOULD delegate to the datasource', async () => {
    await setup.deleteTransaction('id-1');
    const exists = await setup.existsByOwner({ owner: OwnerType.FAMILY, ownerId: 'fam' });

    expect(mocks.transactionDatasource.delete).toHaveBeenCalledWith('id-1');
    expect(mocks.transactionDatasource.exists).toHaveBeenCalledWith({
      owner: 'FAMILY',
      owner_id: 'fam',
    });
    expect(exists).toBe(true);
  });
});

describe('findTransactionScalarsById (spec 085)', () => {
  it('SHOULD map the scalar row, or return undefined WHEN not found', async () => {
    mocks.transactionDatasource.findScalarsById.mockResolvedValueOnce({
      account_id: 'account-1',
      amount_estimated: true,
      category: { system_key: 'INVOICE_PAYMENT' },
      category_id: 'category-1',
      credit_card_id: null,
      currency: 'BRL',
      date: new Date('2026-10-03T00:00:00.000Z'),
      external_lock: null,
      fx_rate: { toFixed: () => '6.123400' },
      fx_rate_source: 'AWESOMEAPI',
      id: 'id-1',
      installment_number: null,
      installment_plan_id: null,
      invoice_month: null,
      occurrence_number: 4,
      original_amount: 3850,
      original_currency: 'EUR',
      owner: 'USER',
      owner_id: 'owner-1',
      paid: true,
      projected: true,
      recurrence_id: 'series-1',
      type: 'EXPENSE',
    });

    expect(await setup.findTransactionScalarsById('id-1')).toEqual({
      accountId: 'account-1',
      amountEstimated: true,
      category: { systemKey: 'INVOICE_PAYMENT' },
      categoryId: 'category-1',
      creditCardId: null,
      currency: 'BRL',
      date: '2026-10-03',
      externalLock: null,
      id: 'id-1',
      installmentNumber: null,
      installmentPlanId: null,
      invoiceMonth: null,
      local: {
        fxRate: '6.123400',
        fxRateSource: 'AWESOMEAPI',
        originalAmount: 3850,
        originalCurrency: 'EUR',
      },
      occurrenceNumber: 4,
      owner: 'USER',
      ownerId: 'owner-1',
      paid: true,
      projected: true,
      recurrenceId: 'series-1',
      type: 'EXPENSE',
    });

    mocks.transactionDatasource.findScalarsById.mockResolvedValueOnce(null);

    expect(await setup.findTransactionScalarsById('id-1')).toBeUndefined();
  });
});

describe('findTransactionById / findTransactions', () => {
  it('SHOULD map the row, or return undefined WHEN not found', async () => {
    expect(await setup.findTransactionById('id-1')).toBe(mocks.transactionEntity);

    mocks.transactionDatasource.findById.mockResolvedValueOnce(null);

    expect(await setup.findTransactionById('id-1')).toBeUndefined();
  });

  it('SHOULD map every row of the owners', async () => {
    const owners = [{ owner: OwnerType.USER, ownerId: 'u' }];

    expect(await setup.findTransactions(owners)).toEqual([mocks.transactionEntity]);
    expect(mocks.transactionDatasource.findByOwners).toHaveBeenCalledWith(owners, 'ACCOUNT', {});
  });

  it('SHOULD convert the invoice refs to the datasource keys (spec 045)', async () => {
    const owners = [{ owner: OwnerType.USER, ownerId: 'u' }];

    await setup.findTransactions(owners, 'CARD' as never, {
      invoiceRefs: [{ creditCardId: 'card-1', invoiceMonth: '2026-10' }],
      paid: false,
    });

    expect(mocks.transactionDatasource.findByOwners).toHaveBeenCalledWith(owners, 'CARD', {
      invoiceRefs: [{ credit_card_id: 'card-1', invoice_month: '2026-10' }],
      paid: false,
    });
  });
});

describe('updateTransaction', () => {
  it('SHOULD forward only the sent fields, converting the date when present', async () => {
    await setup.updateTransaction({ date: '2026-02-28', id: 'id-1', value: 10 });

    expect(mocks.transactionDatasource.update).toHaveBeenCalledWith({
      account_id: undefined,
      category_id: undefined,
      date: new Date('2026-02-28T00:00:00.000Z'),
      description: undefined,
      id: 'id-1',
      owner: undefined,
      owner_id: undefined,
      type: undefined,
      value: 10,
    });
  });

  it('SHOULD keep date undefined WHEN the patch has no date', async () => {
    await setup.updateTransaction({ description: 'x', id: 'id-1' });

    expect(mocks.transactionDatasource.update).toHaveBeenCalledWith(
      expect.objectContaining({ date: undefined, description: 'x' }),
    );
  });
});

describe('card helpers', () => {
  it('SHOULD sum invoices, find purchases and count by card', async () => {
    expect(await setup.findInvoiceTotals(['card-1'])).toEqual([
      {
        amount: 450,
        creditCardId: 'card-1',
        invoiceMonth: '2026-10',
        projectedAmount: 120,
        projectedCount: 1,
      },
    ]);
    expect(
      await setup.findCardPurchases([{ creditCardId: 'card-1', invoiceMonth: '2026-10' }]),
    ).toHaveLength(1);
    expect(mocks.transactionDatasource.findCardPurchases).toHaveBeenCalledWith(
      [{ credit_card_id: 'card-1', invoice_month: '2026-10' }],
      undefined,
    );
    expect(await setup.countByCreditCardId('card-1')).toBe(0);
  });
});

describe('search (spec 084)', () => {
  const search = { categoryIds: ['cat-1'], text: 'mercado' };

  it('SHOULD forward the search terms to the datasource on the list AND on the card purchases', async () => {
    await setup.findTransactions([], undefined, { search });
    await setup.findCardPurchases([{ creditCardId: 'card-1', invoiceMonth: '2026-10' }], search);

    expect(mocks.transactionDatasource.findByOwners).toHaveBeenCalledWith(
      [],
      'ACCOUNT',
      expect.objectContaining({ search }),
    );
    expect(mocks.transactionDatasource.findCardPurchases).toHaveBeenCalledWith(
      [{ credit_card_id: 'card-1', invoice_month: '2026-10' }],
      search,
    );
  });
});

describe('findProjectedByInvoice (spec 096)', () => {
  it('SHOULD map the projected rows of one invoice to the blocking list', async () => {
    expect(await setup.findProjectedByInvoice('card-1', '2026-10')).toEqual([
      {
        date: '2026-10-25',
        description: 'Youtube Premium',
        id: 'p-1',
        recurrenceId: 'series-1',
        value: 10000,
      },
    ]);
    expect(mocks.transactionDatasource.findProjectedByInvoice).toHaveBeenCalledWith(
      'card-1',
      '2026-10',
    );
  });
});

describe('sumDashboardRows projected (spec 096)', () => {
  it('SHOULD map the projected flag of each sum', async () => {
    mocks.transactionDatasource.sumDashboardRows.mockResolvedValueOnce([
      {
        amount: 700,
        category_id: 'c',
        count: 1,
        credit_card_id: 'card-1',
        date: null,
        invoice_month: '2026-10',
        paid: null,
        projected: true,
        tag_id: null,
        type: 'EXPENSE',
      },
    ]);

    const rows = await setup.sumDashboardRows({
      byTag: false,
      currency: 'BRL',
      from: '2026-10-01',
      invoiceRefs: [],
      owners: [{ owner: OwnerType.USER, ownerId: 'o' }],
      to: '2026-10-31',
    });

    expect(rows).toEqual([expect.objectContaining({ projected: true })]);
  });
});

describe('projected (spec 096)', () => {
  it('SHOULD send projected as a column on create', async () => {
    await setup.createTransaction({
      categoryId: 'c',
      creditCardId: 'card',
      currency: 'BRL',
      date: '2026-10-03',
      description: 'x',
      owner: OwnerType.USER,
      ownerId: 'o',
      projected: true,
      type: TransactionType.EXPENSE,
      value: 1,
    });

    expect(mocks.transactionDatasource.create).toHaveBeenCalledWith(
      expect.objectContaining({ projected: true }),
    );
  });
});

describe('tags (spec 043)', () => {
  it('SHOULD send the names as tag_names on create AND update', async () => {
    await setup.createTransaction({
      accountId: 'a',
      categoryId: 'c',
      currency: 'BRL',
      date: '2026-10-03',
      description: 'x',
      owner: OwnerType.USER,
      ownerId: 'o',
      tags: ['fixo'],
      type: TransactionType.EXPENSE,
      value: 1,
    });
    await setup.updateTransaction({ id: 'id', tags: [] });

    expect(mocks.transactionDatasource.create).toHaveBeenCalledWith(
      expect.objectContaining({ tag_names: ['fixo'] }),
    );
    expect(mocks.transactionDatasource.update).toHaveBeenCalledWith(
      expect.objectContaining({ tag_names: [] }),
    );
  });
});

describe('sumDashboardRows', () => {
  it('SHOULD map the query to the datasource AND the rows back', async () => {
    const rows = await setup.sumDashboardRows({
      byTag: false,
      currency: 'BRL',
      from: '2026-10-01',
      invoiceRefs: [{ creditCardId: 'card-1', invoiceMonth: '2026-10' }],
      owners: [],
      to: '2026-10-31',
    });

    expect(mocks.transactionDatasource.sumDashboardRows).toHaveBeenCalledWith(
      expect.objectContaining({
        by_tag: false,
        invoice_refs: [{ credit_card_id: 'card-1', invoice_month: '2026-10' }],
      }),
    );
    expect(rows).toEqual([
      {
        amount: 900,
        categoryId: 'cat-1',
        count: 2,
        creditCardId: null,
        date: '2026-10-03',
        invoiceMonth: null,
        paid: true,
        tagId: null,
        type: 'EXPENSE',
      },
    ]);
  });
});

describe('csv import and export (spec 047)', () => {
  const owners = [{ owner: OwnerType.USER, ownerId: 'o1' }];

  it('SHOULD map the export query to the datasource and map the rows back', async () => {
    const query = {
      accountIds: ['a1'],
      creditCardIds: ['c1'],
      from: '2026-01-01',
      owners,
      to: '2026-12-31',
    };

    expect(await setup.findTransactionsForExport(query)).toHaveLength(1);
    expect(await setup.countTransactionsForExport(query)).toBe(9);
    expect(mocks.transactionDatasource.findForExport).toHaveBeenCalledWith({
      account_ids: ['a1'],
      credit_card_ids: ['c1'],
      from: '2026-01-01',
      owners,
      to: '2026-12-31',
    });
  });

  it('SHOULD create many rows through the datasource in one call', async () => {
    const row = {
      accountId: 'a1',
      categoryId: 'c',
      currency: 'BRL' as const,
      date: '2026-10-02',
      description: 'x',
      owner: OwnerType.USER,
      ownerId: 'o1',
      tags: ['fixo'],
      type: TransactionType.EXPENSE,
      value: 100,
    };

    expect(await setup.createManyTransactions([row, row])).toBe(2);
    expect(mocks.transactionDatasource.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ account_id: 'a1', tag_names: ['fixo'], value: 100 }),
      expect.objectContaining({ account_id: 'a1' }),
    ]);
  });

  it('SHOULD return the duplicate candidates with ISO dates', async () => {
    expect(
      await setup.findDuplicateCandidates({
        from: '2026-10-01',
        owner: owners[0],
        to: '2026-10-31',
      }),
    ).toEqual([
      {
        accountId: 'a1',
        creditCardId: null,
        date: '2026-10-02',
        description: 'x',
        type: TransactionType.EXPENSE,
        value: 100,
      },
    ]);
  });
});

describe('spec 082 reads', () => {
  it('SHOULD map the unpaid scalar rows to the domain shape', async () => {
    const owners = [{ owner: OwnerType.USER, ownerId: 'u1' }];

    expect(await setup.findUnpaidAccountRows(owners, '2026-11-19')).toEqual([
      {
        accountId: 'a1',
        categoryId: 'c1',
        currency: 'BRL',
        date: '2026-10-02',
        description: 'Rent',
        id: 't1',
        occurrenceNumber: null,
        owner: OwnerType.USER,
        ownerId: 'u1',
        recurrenceId: null,
        splitDescription: null,
        splitId: null,
        type: TransactionType.EXPENSE,
        value: 1000,
      },
    ]);
    expect(mocks.transactionDatasource.findUnpaidAccountRows).toHaveBeenCalledWith(
      owners,
      '2026-11-19',
    );
  });

  it('SHOULD map the grouped purchase counts', async () => {
    expect(
      await setup.countCardPurchasesByInvoice([
        { creditCardId: 'card-1', invoiceMonth: '2026-10' },
      ]),
    ).toEqual([{ count: 4, creditCardId: 'card-1', invoiceMonth: '2026-10' }]);
    expect(mocks.transactionDatasource.countCardPurchases).toHaveBeenCalledWith([
      { credit_card_id: 'card-1', invoice_month: '2026-10' },
    ]);
  });

  it('SHOULD map the description dictionary rows (spec 129)', async () => {
    const query = {
      from: '2025-12-01',
      limit: 1000,
      owners: [],
      to: '2026-11-30',
      today: '2026-11-30',
    };

    expect(await setup.findDescriptionDictionary(query)).toEqual([
      {
        accountId: 'acc-1',
        categoryId: 'cat-1',
        count: 3,
        creditCardId: undefined,
        currency: 'BRL',
        description: 'Uber',
        fixedAmount: undefined,
        lastUsedAt: '2026-11-20',
        owner: 'USER',
        ownerId: 'u1',
        score: 1.5,
        tagIds: [],
        type: 'EXPENSE',
      },
    ]);
    expect(mocks.transactionDatasource.findDescriptionDictionary).toHaveBeenCalledWith(query);
  });
});
