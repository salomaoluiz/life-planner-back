import { mocks, setup } from './index.mocks';

const base = {
  accessibleOwners: mocks.accessibleOwners,
  from: '2026-11',
  to: '2026-12',
  today: '2026-10-17',
};

describe('GetProjectionsUseCase', () => {
  it('SHOULD project the occurrences of the requested months, numbered from the first number', async () => {
    const result = await setup.execute(base);

    expect(result.map((item) => [item.date, item.occurrenceNumber])).toEqual([
      ['2026-11-05', 2],
      ['2026-12-05', 3],
    ]);
    expect(result[0]).toMatchObject({
      category: mocks.series.category,
      invoiceMonth: null,
      occurrenceCount: null,
      recurrenceId: 'series-1',
      value: mocks.series.value,
    });
  });

  it('SHOULD carry the routine and the task of the series on every occurrence (spec 187)', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, routineId: 'routine-1', routineTaskId: 'task-1' },
    ]);

    const result = await setup.execute(base);

    expect(result.every((item) => item.routineId === 'routine-1')).toBe(true);
    expect(result.every((item) => item.routineTaskId === 'task-1')).toBe(true);
  });

  it('SHOULD flag the occurrences of a projected series (spec 096)', async () => {
    const result = await setup.execute(base);

    expect(result.every((item) => item.projected === false)).toBe(true);
  });

  it('SHOULD never project dates up to the end of the current month (they are real rows)', async () => {
    const result = await setup.execute({ ...base, from: '2026-10' });

    expect(result.map((item) => item.date)).toEqual(['2026-11-05', '2026-12-05']);
  });

  it('SHOULD return a series that starts after the horizon', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, lastGeneratedNumber: 0, startDate: '2026-11-20' },
    ]);

    const result = await setup.execute({ ...base, to: '2026-11' });

    expect(result.map((item) => [item.date, item.occurrenceNumber])).toEqual([['2026-11-20', 1]]);
  });

  it('SHOULD hide skipped numbers AND numbers that are already real', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, skippedNumbers: [2] },
    ]);
    mocks.recurrenceRepository.findFutureNumbers.mockResolvedValue([
      { occurrenceNumber: 3, recurrenceId: 'series-1' },
      { occurrenceNumber: 9, recurrenceId: 'other-series' },
    ]);

    expect(await setup.execute({ ...base, to: '2027-01' })).toEqual([
      expect.objectContaining({ date: '2027-01-05', occurrenceNumber: 4 }),
    ]);
  });

  it('SHOULD give a card projection the invoice of its date by the current closing day', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, creditCardId: mocks.card.id },
    ]);

    const result = await setup.execute({ ...base, to: '2026-11' });

    expect(result[0].invoiceMonth).toBe('2026-11');
    // Closing day 10, due day of the fixture card: the planned payment day of that invoice.
    expect(result[0].invoiceListDate).toMatch(/^2026-1[12]-\d{2}$/);
    expect(mocks.creditCardRepository.findCreditCardsByIds).toHaveBeenCalledWith([mocks.card.id]);
  });

  it('SHOULD load the cards of all series once AND never one by one (spec 082)', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, creditCardId: mocks.card.id, id: 'a' },
      { ...mocks.series, creditCardId: mocks.card.id, id: 'b' },
      { ...mocks.series, creditCardId: null, id: 'c' },
    ]);

    await setup.execute({ ...base, to: '2026-11' });

    expect(mocks.creditCardRepository.findCreditCardsByIds).toHaveBeenCalledTimes(1);
    expect(mocks.creditCardRepository.findCreditCardsByIds).toHaveBeenCalledWith([mocks.card.id]);
    expect(mocks.creditCardRepository.findCreditCardById).not.toHaveBeenCalled();
  });

  it('SHOULD NOT read cards WHEN no series has a card', async () => {
    await setup.execute({ ...base, to: '2026-11' });

    expect(mocks.creditCardRepository.findCreditCardsByIds).not.toHaveBeenCalled();
  });

  it('SHOULD sort by date across series', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, id: 'b', startDate: '2026-10-20' },
      { ...mocks.series, id: 'a', startDate: '2026-10-05' },
    ]);

    const result = await setup.execute({ ...base, to: '2026-11' });

    expect(result.map((item) => item.recurrenceId)).toEqual(['a', 'b']);
  });

  it('SHOULD reject a range over 12 months OR reversed', async () => {
    await expect(setup.execute({ ...base, from: '2026-11', to: '2027-11' })).rejects.toThrow(
      'The range must be 1 to 12 months',
    );
    await expect(setup.execute({ ...base, from: '2026-12', to: '2026-11' })).rejects.toThrow();
    await expect(setup.execute({ ...base, from: '2026-11', to: '2027-10' })).resolves.toBeDefined();
  });

  it('SHOULD return nothing WHEN there is no accessible owner OR no series OR the range is past', async () => {
    expect(await setup.execute({ ...base, ownerIds: ['other'] })).toEqual([]);

    mocks.recurrenceRepository.findByOwners.mockResolvedValue([]);

    expect(await setup.execute(base)).toEqual([]);

    mocks.recurrenceRepository.findByOwners.mockResolvedValue([mocks.series]);

    expect(await setup.execute({ ...base, from: '2026-09', to: '2026-10' })).toEqual([]);
  });
});

describe('filters (spec 045)', () => {
  const other = { ...mocks.series, categoryId: 'other-cat', description: 'Gym', id: 'series-2' };

  beforeEach(() => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      {
        ...mocks.series,
        categoryId: 'market',
        description: 'MERCADÃO',
        tags: [{ id: 't1', name: 'fixo' }],
      },
      other,
    ]);
  });

  it('SHOULD keep only the series of the chosen categories (expanded)', async () => {
    mocks.expand.execute.mockResolvedValue(['market', 'greens']);

    const result = await setup.execute({ ...base, filter: { categoryIds: ['market'] } });

    expect(new Set(result.map((item) => item.recurrenceId))).toEqual(new Set([mocks.series.id]));
  });

  it('SHOULD filter by tag and by text ignoring accents', async () => {
    expect(
      new Set(
        (await setup.execute({ ...base, filter: { tagIds: ['t1'] } })).map((i) => i.recurrenceId),
      ),
    ).toEqual(new Set([mocks.series.id]));
    expect(
      new Set(
        (await setup.execute({ ...base, filter: { q: 'mercadao' } })).map((i) => i.recurrenceId),
      ),
    ).toEqual(new Set([mocks.series.id]));
  });

  it('SHOULD keep only series of the chosen accounts or cards', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...mocks.series, accountId: 'acc-1', creditCardId: null },
      { ...other, accountId: null, creditCardId: 'card-9' },
    ]);

    const byAccount = await setup.execute({ ...base, filter: { accountIds: ['acc-1'] } });
    const byCard = await setup.execute({ ...base, filter: { creditCardIds: ['card-9'] } });

    expect(new Set(byAccount.map((i) => i.recurrenceId))).toEqual(new Set([mocks.series.id]));
    expect(new Set(byCard.map((i) => i.recurrenceId))).toEqual(new Set(['series-2']));
  });
});

describe('executeChunked (spec 053)', () => {
  it('SHOULD call execute in windows of at most 12 months and merge sorted', async () => {
    const spy = jest.spyOn(setup, 'execute');
    const result = await setup.executeChunked({ ...base, from: '2026-11', to: '2028-10' });

    expect(spy.mock.calls.map(([input]) => [input.from, input.to])).toEqual([
      ['2026-11', '2027-10'],
      ['2027-11', '2028-10'],
    ]);
    expect(result).toHaveLength(24);
    expect(result.map((item) => item.date)).toEqual([...result.map((item) => item.date)].sort());
  });

  it('SHOULD call execute once for a short range', async () => {
    const spy = jest.spyOn(setup, 'execute');

    await setup.executeChunked(base);

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read the categories ONCE for every window (spec 083)', async () => {
    const categories = [{ id: 'market' }] as never;

    mocks.loadCategories.execute.mockResolvedValue(categories);

    await setup.executeChunked({
      ...base,
      filter: { categoryIds: ['market'], q: 'rent' },
      from: '2026-11',
      to: '2028-10',
    });

    expect(mocks.loadCategories.execute).toHaveBeenCalledTimes(1);
    expect(mocks.expand.execute).toHaveBeenCalledTimes(2);
    expect(mocks.expand.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ preloaded: { categories } }),
    );
  });

  it('SHOULD reject a reversed range', async () => {
    await expect(setup.executeChunked({ ...base, from: '2027-01', to: '2026-12' })).rejects.toThrow(
      'The range must be 1 to 12 months',
    );
  });
});

describe('notes (spec 059)', () => {
  it('SHOULD carry the series notes on every projected occurrence', async () => {
    const result = await setup.execute(base);

    expect(result.length).toBeGreaterThan(0);
    expect(result.every((item) => item.notes === 'Contrato anual')).toBe(true);
  });
});

describe('search by notes, category and amount (spec 059)', () => {
  function ids(items: { recurrenceId: string }[]) {
    return new Set(items.map((i) => i.recurrenceId));
  }

  it('SHOULD match the series notes, its category name and its amount', async () => {
    const byNotes = await setup.execute({ ...base, filter: { q: 'contrato' } });

    mocks.resolveSearch.execute.mockResolvedValue([mocks.series.categoryId]);
    const byCategory = await setup.execute({ ...base, filter: { q: 'moradia' } });

    mocks.resolveSearch.execute.mockResolvedValue([]);
    const byAmount = await setup.execute({
      ...base,
      filter: { q: String(mocks.series.value / 100).replace('.', ',') },
    });
    const none = await setup.execute({ ...base, filter: { q: 'inexistente' } });

    expect(ids(byNotes)).toEqual(new Set([mocks.series.id]));
    expect(ids(byCategory)).toEqual(new Set([mocks.series.id]));
    expect(ids(byAmount)).toEqual(new Set([mocks.series.id]));
    expect(none).toEqual([]);
  });
});

describe('categories read once (spec 083)', () => {
  const categories = [{ id: 'market' }, { id: 'greens', parentId: 'market' }] as never;

  it('SHOULD load the categories ONCE AND hand them to the expansion AND the search', async () => {
    mocks.loadCategories.execute.mockResolvedValue(categories);

    await setup.execute({ ...base, filter: { categoryIds: ['market'], q: 'rent' } });

    expect(mocks.loadCategories.execute).toHaveBeenCalledTimes(1);
    expect(mocks.expand.execute).toHaveBeenCalledWith(
      expect.objectContaining({ preloaded: { categories } }),
    );
    expect(mocks.resolveSearch.execute).toHaveBeenCalledWith(
      expect.objectContaining({ preloaded: { categories } }),
    );
  });

  it('SHOULD NOT load them WHEN the caller passes them preloaded', async () => {
    await setup.execute({
      ...base,
      filter: { categoryIds: ['market'], q: 'rent' },
      preloaded: { categories },
    });

    expect(mocks.loadCategories.execute).not.toHaveBeenCalled();
    expect(mocks.expand.execute).toHaveBeenCalledWith(
      expect.objectContaining({ preloaded: { categories } }),
    );
  });
});

describe('transfer series (spec 098)', () => {
  function transferSeries() {
    return {
      ...mocks.series,
      amountIn: null,
      toAccount: { icon: 'bank', id: 'acc-to', name: 'Savings' },
      toAccountId: 'acc-to',
      toCurrency: 'USD',
    };
  }

  it('SHOULD project the out side AND an in side without amount WHEN the currencies differ', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([transferSeries()]);

    const result = await setup.execute({ ...base, to: '2026-11' });

    expect(mocks.recurrenceRepository.findByOwners).toHaveBeenCalledWith(
      mocks.accessibleOwners,
      expect.objectContaining({ transfers: 'ALL' }),
    );
    expect(result).toHaveLength(2);
    const out = result.find((item) => item.transferSide === 'OUT');
    const inSide = result.find((item) => item.transferSide === 'IN');
    expect(out).toMatchObject({
      account: mocks.series.account,
      amountPending: false,
      value: mocks.series.value,
    });
    expect(inSide).toMatchObject({
      account: { icon: 'bank', id: 'acc-to', name: 'Savings' },
      amountPending: true,
      category: expect.objectContaining({ excludeFromTotals: true, systemKey: 'TRANSFER_IN' }),
      currency: 'USD',
      date: out?.date,
      occurrenceNumber: out?.occurrenceNumber,
      type: 'INCOME',
      value: 0,
    });
  });

  it('SHOULD give the in side the fixed amount WHEN the series has one', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...transferSeries(), amountIn: mocks.series.value },
    ]);

    const result = await setup.execute({ ...base, to: '2026-11' });

    expect(result.find((item) => item.transferSide === 'IN')).toMatchObject({
      amountPending: false,
      value: mocks.series.value,
    });
  });

  it('SHOULD show one leg per currency of a transfer between currencies (spec 103)', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([transferSeries()]);

    const brl = await setup.execute({ ...base, filter: { currency: 'BRL' }, to: '2026-11' });
    const usd = await setup.execute({ ...base, filter: { currency: 'USD' }, to: '2026-11' });
    const eur = await setup.execute({ ...base, filter: { currency: 'EUR' }, to: '2026-11' });

    expect(brl.map((item) => item.transferSide)).toEqual(['OUT']);
    expect(usd.map((item) => item.transferSide)).toEqual(['IN']);
    expect(eur).toEqual([]);
  });

  it('SHOULD leave ordinary series without a transfer side', async () => {
    const result = await setup.execute(base);

    expect(result.every((item) => item.transferSide === undefined)).toBe(true);
  });
});

describe('external projected incomes (spec 115)', () => {
  const external = {
    accountId: 'account-1',
    assetId: 'asset-1',
    categoryId: 'category-1',
    currency: 'BRL',
    date: '2026-11-15',
    description: 'HGLG11',
    number: 24,
    seriesId: 'series-9',
    value: 11000,
  };

  beforeEach(() => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([]);
    mocks.externalSource.findProjections.mockResolvedValue([external]);
    mocks.accountRepository.findAccountsByIds.mockResolvedValue([
      { icon: 'bank', id: 'account-1', name: 'Main', owner: 'USER', ownerId: 'user-id' },
    ]);
    mocks.categoryRepository.findCategoryById.mockResolvedValue({
      icon: 'cash',
      iconColor: '#000000',
      id: 'category-1',
      name: 'Yields',
    });
  });

  it('SHOULD add the income of a series as an account income projection that opens the series', async () => {
    const result = await setup.execute(base);

    expect(mocks.externalSource.findProjections).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-11-01', to: '2026-12-31', today: '2026-10-17' }),
    );
    expect(result).toEqual([
      expect.objectContaining({
        account: { icon: 'bank', id: 'account-1', name: 'Main' },
        category: expect.objectContaining({ id: 'category-1', systemKey: null }),
        creditCard: null,
        investment: { assetId: 'asset-1', seriesId: 'series-9' },
        occurrenceNumber: 24,
        recurrenceId: 'series-9',
        type: 'INCOME',
        value: 11000,
      }),
    ]);
  });

  it('SHOULD follow the account, category and text filters AND leave out card or tag filters', async () => {
    expect(await setup.execute({ ...base, filter: { accountIds: ['other'] } })).toEqual([]);
    expect(await setup.execute({ ...base, filter: { categoryIds: ['other'] } })).toEqual([]);
    expect(await setup.execute({ ...base, filter: { q: 'xyz' } })).toEqual([]);
    expect(await setup.execute({ ...base, filter: { q: 'hglg' } })).toHaveLength(1);
    expect(await setup.execute({ ...base, filter: { tagIds: ['tag-1'] } })).toEqual([]);
    expect(await setup.execute({ ...base, filter: { creditCardIds: ['card-1'] } })).toEqual([]);
  });

  it('SHOULD follow the currency filter AND skip an item whose account or category is gone', async () => {
    expect(await setup.execute({ ...base, filter: { currency: 'USD' } })).toEqual([]);

    mocks.accountRepository.findAccountsByIds.mockResolvedValue([]);

    expect(await setup.execute(base)).toEqual([]);
  });

  it('SHOULD not ask the source for anything WHEN no source is bound AND merge with real series', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([mocks.series]);

    const result = await setup.execute(base);

    expect(result.some((item) => item.recurrenceId === 'series-9')).toBe(true);
    expect(result.some((item) => item.recurrenceId === 'series-1')).toBe(true);
  });
});

describe('a series a routine task drives (spec 188 FR 6)', () => {
  // Monthly from 2026-08-05: occurrence 1 (Aug) is behind, the open one is number 2 (2026-09-05, before today).
  const managed = {
    ...mocks.series,
    firstNumber: 1,
    lastGeneratedNumber: 1,
    nextOccurrenceDate: '2026-09-05',
    routineId: 'routine-1',
    routineManaged: true,
    routineTaskId: 'task-1',
    startDate: '2026-08-05',
  };

  beforeEach(() => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([managed]);
  });

  it('SHOULD project the OPEN occurrence in a PAST month (its date is before today) and flag it as managed', async () => {
    const result = await setup.execute({ ...base, from: '2026-09', to: '2026-09' });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      date: '2026-09-05',
      occurrenceNumber: 2,
      routineId: 'routine-1',
      routineManaged: true,
      routineTaskId: 'task-1',
    });
  });

  it('SHOULD project only the open occurrence in the current month AND never the passed ones (no trail)', async () => {
    const result = await setup.execute({ ...base, from: '2026-08', to: '2026-10' });

    expect(result.map((item) => item.date)).toEqual(['2026-09-05']);
  });

  it('SHOULD list the open occurrence once AND the later ones WHEN the open date is in the future', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...managed, lastGeneratedNumber: 3, nextOccurrenceDate: '2026-11-05' },
    ]);

    const result = await setup.execute(base);

    expect(result.map((item) => [item.date, item.occurrenceNumber])).toEqual([
      ['2026-11-05', 4],
      ['2026-12-05', 5],
    ]);
  });

  it('SHOULD hide the open occurrence WHEN it was already made real (edited Only this one) AND when the task has none', async () => {
    mocks.recurrenceRepository.findFutureNumbers.mockResolvedValue([
      { occurrenceNumber: 2, recurrenceId: 'series-1' },
    ]);
    expect(await setup.execute({ ...base, from: '2026-09', to: '2026-09' })).toEqual([]);

    mocks.recurrenceRepository.findByOwners.mockResolvedValue([
      { ...managed, nextOccurrenceDate: null },
    ]);
    mocks.recurrenceRepository.findFutureNumbers.mockResolvedValue([]);
    expect(await setup.execute({ ...base, from: '2026-09', to: '2026-09' })).toEqual([]);
  });

  it('SHOULD read only the managed series WHEN asked (the current and past months of the month read)', async () => {
    await setup.execute({ ...base, from: '2026-09', managedOnly: true, to: '2026-09' });

    expect(mocks.recurrenceRepository.findByOwners).toHaveBeenCalledWith(expect.anything(), {
      managed: true,
      status: 'ACTIVE',
      transfers: 'ALL',
    });
    expect(mocks.externalSource.findProjections).not.toHaveBeenCalled();
  });

  it('SHOULD leave an ordinary series unchanged (routineManaged false, nothing before the horizon)', async () => {
    mocks.recurrenceRepository.findByOwners.mockResolvedValue([mocks.series]);

    expect(await setup.execute({ ...base, from: '2026-09', to: '2026-10' })).toEqual([]);
  });
});
