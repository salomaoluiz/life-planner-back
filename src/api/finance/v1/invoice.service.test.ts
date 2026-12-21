import { mocks, setup } from './invoice.service.mocks';

describe('split parts (spec 130)', () => {
  it('SHOULD carry splitId, splitPosition and descriptionInherited only on split parts, plus splits and purchaseCount', async () => {
    const part = Object.assign(
      Object.create(Object.getPrototypeOf(mocks.purchase)),
      mocks.purchase,
      { descriptionInherited: true, id: 'part-1', splitId: 'split-1', splitPosition: 2 },
    );
    const summary = {
      'split-1': {
        date: '2026-11-24',
        description: 'Market',
        matchedCount: 1,
        matchedTotal: 100,
        partCount: 1,
        total: 100,
      },
    };

    mocks.getInvoice.execute.mockResolvedValueOnce({
      ...(await mocks.getInvoice.execute({})),
      inbox: [],
      purchaseCount: 2,
      purchases: [mocks.purchase, part],
    });
    mocks.splitLookups.forInvoices.mockResolvedValueOnce([summary]);

    const result = await setup.findOne(mocks.userId, mocks.card.id, '2026-10', '2026-11-02');

    expect(result.purchaseCount).toBe(2);
    expect(result.splits).toEqual(summary);
    expect(result.purchases[0]).toMatchObject({
      descriptionInherited: undefined,
      splitId: undefined,
      splitPosition: undefined,
    });
    expect(result.purchases[1]).toMatchObject({
      descriptionInherited: true,
      splitId: 'split-1',
      splitPosition: 2,
    });
  });

  it('SHOULD omit splits for an invoice without parts', async () => {
    const result = await setup.findOne(mocks.userId, mocks.card.id, '2026-10', '2026-11-02');

    expect(result.splits).toBeUndefined();
    expect(result.purchaseCount).toBe(1);
  });
});

describe('findForList', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-10-15T12:00:00.000Z') }));
  afterEach(() => jest.useRealTimers());

  it('SHOULD default today to São Paulo AND map card and purchases to the API shape', async () => {
    const [result] = await setup.findForList(mocks.userId, '2026-11', ['o1']);

    expect(mocks.getInvoicesForList.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      filter: undefined,
      inbox: [],
      month: '2026-11',
      ownerIds: ['o1'],
      today: '2026-10-15',
    });
    expect(result.card).toMatchObject({ id: mocks.card.id, title: mocks.card.title });
    expect(result.purchases[0]).toMatchObject({
      category: mocks.purchase.category.name,
      description: mocks.purchase.description,
      id: mocks.purchase.id,
      value: mocks.purchase.value,
    });
    expect(result.invoice.amount).toBe(45000);
    expect(result.purchases[0].prepaid).toBe(false);
    expect(result.purchases[0].projected).toBeUndefined();
    expect(result.purchases[0].notes).toBe(mocks.purchase.notes);
    expect(result.credits[0]).toMatchObject({
      id: mocks.refund.id,
      kind: 'REFUND',
      value: mocks.refund.value,
    });
  });

  it('SHOULD forward the filter AND expose the filtered totals (spec 045)', async () => {
    mocks.getInvoicesForList.execute.mockResolvedValueOnce([
      {
        ...(await mocks.getInvoicesForList.execute({}))[0],
        filtered: { filteredTotal: 41230, matchedCount: 3, purchaseCount: 14 },
        inbox: [],
        purchaseCount: 14,
      },
    ]);

    const [result] = await setup.findForList(mocks.userId, undefined, undefined, undefined, {
      from: '2025-01-01',
      to: '2025-02-28',
    });

    expect(mocks.getInvoicesForList.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ filter: { from: '2025-01-01', to: '2025-02-28' } }),
    );
    expect(result).toMatchObject({ filteredTotal: 41230, matchedCount: 3, purchaseCount: 14 });
  });

  it('SHOULD forward the client today', async () => {
    await setup.findForList(mocks.userId, '2026-11', undefined, '2026-11-02');

    expect(mocks.getInvoicesForList.execute).toHaveBeenCalledWith(
      expect.objectContaining({ today: '2026-11-02' }),
    );
  });
});

describe('findOne', () => {
  it('SHOULD read one invoice of the card', async () => {
    const result = await setup.findOne(mocks.userId, mocks.card.id, '2026-10', '2026-11-02');

    expect(mocks.getInvoice.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      creditCardId: mocks.card.id,
      inbox: [],
      invoiceMonth: '2026-10',
      today: '2026-11-02',
    });
    expect(result.invoice.referenceMonth).toBe('2026-10');
  });
});

describe('pay / undo', () => {
  it('SHOULD default paidOn to today AND return the payment', async () => {
    const result = await setup.pay(
      mocks.userId,
      mocks.card.id,
      '2026-10',
      { method: 'EXTERNAL' as never },
      '2026-11-05',
    );

    expect(mocks.payInvoice.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      accountId: undefined,
      creditCardId: mocks.card.id,
      invoiceMonth: '2026-10',
      method: 'EXTERNAL',
      paidOn: '2026-11-05',
      today: '2026-11-05',
    });
    expect(result).toEqual(mocks.payment);
  });

  it('SHOULD use the sent paidOn', async () => {
    await setup.pay(
      mocks.userId,
      mocks.card.id,
      '2026-10',
      { accountId: 'acc', method: 'ACCOUNT' as never, paidOn: '2026-11-03' },
      '2026-11-05',
    );

    expect(mocks.payInvoice.execute).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'acc', paidOn: '2026-11-03' }),
    );
  });

  it('SHOULD undo through the use case', async () => {
    await setup.undo(mocks.userId, mocks.card.id, '2026-10');

    expect(mocks.undoInvoicePayment.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      creditCardId: mocks.card.id,
      invoiceMonth: '2026-10',
    });
  });
});

describe('series rows (spec 096)', () => {
  it('SHOULD expose the series id of a purchase that belongs to one', async () => {
    mocks.getInvoicesForList.execute.mockResolvedValueOnce([
      {
        card: mocks.card,
        credits: [],
        inbox: [],
        invoice: (await setup.findForList(mocks.userId, '2026-11', ['o1']))[0].invoice,
        purchases: [{ ...mocks.purchase, projected: true, recurrenceId: 'series-1' }],
      },
    ]);

    const [result] = await setup.findForList(mocks.userId, '2026-11', ['o1']);

    expect(result.purchases[0]).toMatchObject({ projected: true, recurrenceId: 'series-1' });
  });
});

describe('open "To record" items (spec 166)', () => {
  const projected = {
    accountId: null,
    countsInBalance: true,
    creditCardId: 'card',
    item: {
      accountId: null,
      amount: 5000,
      categoryId: null,
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
      creditCardId: 'card',
      currency: 'BRL',
      date: '2026-10-17',
      description: 'Restaurante',
      id: 'item-1',
      kind: 'EXPENSE',
      missingFxCount: 0,
      month: null,
      owner: 'USER',
      ownerId: 'owner',
      source: 'API',
      sourceText: 'Cartão',
      tokenName: 'Wallet',
    },
  };

  it('SHOULD list the items of the invoice with countsInBalance AND omit the key without items', async () => {
    mocks.getInvoice.execute.mockResolvedValueOnce({
      ...(await mocks.getInvoice.execute({})),
      inbox: [projected],
    });

    const withItems = await setup.findOne(mocks.userId, mocks.card.id, '2026-10', '2026-11-02');
    const without = await setup.findOne(mocks.userId, mocks.card.id, '2026-10', '2026-11-02');

    expect(withItems.inbox).toEqual([
      expect.objectContaining({ countsInBalance: true, description: 'Restaurante', id: 'item-1' }),
    ]);
    expect(without).not.toHaveProperty('inbox');
  });

  it('SHOULD read the items once, pass them down AND skip them when the switch is off', async () => {
    mocks.getInboxProjectionUseCase.execute.mockResolvedValueOnce([projected]);
    await setup.findOne(mocks.userId, mocks.card.id, '2026-10', '2026-11-02');
    await setup.findForList(mocks.userId, '2026-11', undefined, '2026-11-02', undefined, false);

    expect(mocks.getInvoice.execute).toHaveBeenCalledWith(
      expect.objectContaining({ inbox: [projected] }),
    );
    expect(mocks.getInboxProjectionUseCase.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ includeInbox: false }),
    );
  });
});
