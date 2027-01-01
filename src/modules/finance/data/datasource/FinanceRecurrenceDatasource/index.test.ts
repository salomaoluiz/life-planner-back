import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'owner-1' }];

describe('Method create', () => {
  it('SHOULD insert the series, its rows AND the ledger of the paid first row in ONE transaction', async () => {
    expect(await setup.create(mocks.accountParams)).toBe('recurrence-1');

    expect(spies.transaction).toHaveBeenCalledTimes(1);
    expect(spies.queryRaw).not.toHaveBeenCalled();
    expect(spies.rowCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          account_id: 'account-1',
          invoice_month: null,
          occurrence_number: 1,
          paid: true,
          recurrence_id: 'recurrence-1',
          type: 'EXPENSE',
          value: 200000,
        }),
      ],
    });
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -200000 } },
      where: { id: 'account-1' },
    });
  });

  it('SHOULD apply ONE ledger increment per account for many paid rows', async () => {
    await setup.create({
      ...mocks.accountParams,
      rows: [1, 2, 3].map((number) => ({
        date: new Date(`2026-0${number}-05T00:00:00.000Z`),
        number,
        paid: true,
      })),
    });

    expect(spies.accountUpdate).toHaveBeenCalledTimes(1);
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -600000 } },
      where: { id: 'account-1' },
    });
  });

  it('SHOULD store unpaid account rows without touching the ledger', async () => {
    await setup.create({ ...mocks.accountParams, rows: [{ date: new Date(), number: 1 }] });

    expect(spies.rowCreateMany.mock.calls[0][0].data[0].paid).toBe(false);
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD create a series with no rows without calling createMany', async () => {
    await setup.create({ ...mocks.accountParams, rows: [] });

    expect(spies.rowCreateMany).not.toHaveBeenCalled();
  });

  it('SHOULD lock the card, keep card rows with a NULL paid AND their invoice month', async () => {
    await setup.create({
      ...mocks.accountParams,
      account_id: undefined,
      credit_card_id: 'card-1',
      rows: [{ date: new Date('2026-10-05T00:00:00.000Z'), invoice_month: '2026-11', number: 1 }],
    });

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('FOR UPDATE');
    expect(spies.rowCreateMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({ credit_card_id: 'card-1', invoice_month: '2026-11', paid: null }),
    );
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD store the projected flag on the card series AND on every row (spec 096)', async () => {
    await setup.create({
      ...mocks.accountParams,
      account_id: undefined,
      credit_card_id: 'card-1',
      projected: true,
      rows: [{ date: new Date('2026-10-05T00:00:00.000Z'), invoice_month: '2026-11', number: 1 }],
    });

    expect(spies.recurrenceCreate.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ projected: true }),
    );
    expect(spies.rowCreateMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({ projected: true }),
    );
  });

  it('SHOULD write nothing WHEN a card invoice is already paid', async () => {
    spies.paymentFindFirst.mockResolvedValue({ id: 'payment-1' });

    await expect(
      setup.create({
        ...mocks.accountParams,
        account_id: undefined,
        credit_card_id: 'card-1',
        rows: [{ date: new Date(), invoice_month: '2026-11', number: 1 }],
      }),
    ).rejects.toThrow('Invoice is paid');
    expect(spies.recurrenceCreate).not.toHaveBeenCalled();
  });
});

describe('reads', () => {
  it('SHOULD find a series by id with its summaries', async () => {
    spies.recurrenceFindUnique.mockResolvedValue({ id: 'recurrence-1' });

    expect(await setup.findById('recurrence-1')).toEqual({ id: 'recurrence-1' });
    expect(spies.recurrenceFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'recurrence-1' } }),
    );
  });

  it('SHOULD filter by owner, source and status', async () => {
    spies.recurrenceFindMany.mockResolvedValue([]);

    await setup.findByOwners(owners, { account_id: 'account-1', status: 'ACTIVE' });

    expect(spies.recurrenceFindMany.mock.calls[0][0].where).toEqual({
      AND: [
        { OR: [{ owner: 'USER', owner_id: 'owner-1' }] },
        { credit_card_id: undefined, status: 'ACTIVE' },
        { OR: [{ account_id: 'account-1' }, { to_account_id: 'account-1' }] },
        { to_account_id: null },
      ],
    });
  });

  it.each([
    ['ALL', []],
    ['ONLY', [{ to_account_id: { not: null } }]],
    ['EXCLUDE', [{ to_account_id: null }]],
  ] as const)(
    'SHOULD handle transfer series with transfers=%s (spec 098)',
    async (transfers, extra) => {
      spies.recurrenceFindMany.mockResolvedValue([]);

      await setup.findByOwners(owners, { transfers });

      expect(spies.recurrenceFindMany.mock.calls[0][0].where.AND.slice(2)).toEqual(extra);
    },
  );

  it('SHOULD only look for ACTIVE series due up to the horizon', async () => {
    const horizon = new Date('2026-10-31T00:00:00.000Z');
    spies.recurrenceFindMany.mockResolvedValue([]);

    await setup.findDue(owners, horizon);

    expect(spies.recurrenceFindMany.mock.calls[0][0].where).toEqual({
      AND: [
        { OR: [{ owner: 'USER', owner_id: 'owner-1' }] },
        { next_occurrence_date: { lte: horizon }, routine_managed: false, status: 'ACTIVE' },
      ],
    });
  });

  it('SHOULD read the ACTIVE transfer series into the accounts with ONE scalar query (spec 172 FR 7)', async () => {
    spies.recurrenceFindMany.mockResolvedValue([]);

    await setup.findActiveTransferSeriesInto(owners, ['account-1']);

    const args = spies.recurrenceFindMany.mock.calls[0][0];

    expect(args.include).toBeUndefined();
    expect(args.where).toEqual({
      AND: [
        { OR: [{ owner: 'USER', owner_id: 'owner-1' }] },
        { status: 'ACTIVE', to_account_id: { in: ['account-1'] } },
      ],
    });
    expect(Object.keys(args.select).sort()).toEqual([
      'amount_in',
      'end_date',
      'first_number',
      'frequency_interval',
      'frequency_unit',
      'last_generated_number',
      'skipped_numbers',
      'start_date',
      'to_account_id',
      'value',
    ]);
  });

  it('SHOULD NOT query without owners or accounts (spec 172)', async () => {
    spies.recurrenceFindMany.mockClear();

    expect(await setup.findActiveTransferSeriesInto([], ['account-1'])).toEqual([]);
    expect(await setup.findActiveTransferSeriesInto(owners, [])).toEqual([]);
    expect(spies.recurrenceFindMany).not.toHaveBeenCalled();
  });

  it('SHOULD select only the scalar columns of the due series (no relations)', async () => {
    spies.recurrenceFindMany.mockResolvedValue([]);

    await setup.findDue(owners, new Date('2026-10-31T00:00:00.000Z'));

    const args = spies.recurrenceFindMany.mock.calls[0][0];

    expect(args.include).toBeUndefined();
    expect(Object.keys(args.select).sort()).toEqual([
      'credit_card_id',
      'end_date',
      'first_number',
      'frequency_interval',
      'frequency_unit',
      'id',
      'last_generated_number',
      'skipped_numbers',
      'start_date',
      'to_account_id',
    ]);
  });

  it('SHOULD return no future numbers without querying WHEN there is no series', async () => {
    expect(await setup.findFutureNumbers([])).toEqual([]);
    expect(spies.rowFindMany).not.toHaveBeenCalled();
  });

  it('SHOULD return the future numbers of the series', async () => {
    spies.rowFindMany.mockResolvedValue([{ occurrence_number: 7, recurrence_id: 'r-1' }]);

    expect(await setup.findFutureNumbers([{ after_number: 5, recurrence_id: 'r-1' }])).toEqual([
      { occurrence_number: 7, recurrence_id: 'r-1' },
    ]);
    expect(spies.rowFindMany).toHaveBeenCalledWith({
      select: { occurrence_number: true, recurrence_id: true },
      where: { OR: [{ occurrence_number: { gt: 5 }, recurrence_id: 'r-1' }] },
    });
  });

  it('SHOULD list the real occurrences ordered by number', async () => {
    spies.rowFindMany.mockResolvedValue([{ id: 'transaction-1' }]);

    expect(await setup.findOccurrences('recurrence-1')).toEqual([{ id: 'transaction-1' }]);
    expect(spies.rowFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { occurrence_number: 'asc' },
        where: { recurrence_id: 'recurrence-1' },
      }),
    );
  });
});

describe('Method materialize', () => {
  const params = {
    expected_last: 1,
    id: 'recurrence-1',
    last_generated_number: 3,
    next_occurrence_date: new Date('2026-12-05T00:00:00.000Z'),
    rows: [{ date: new Date('2026-11-05T00:00:00.000Z'), number: 2 }],
    status: 'ACTIVE' as const,
  };
  const locked = {
    account_id: 'account-1',
    category_id: 'cat-1',
    credit_card_id: null,
    description: 'Rent',
    last_generated_number: 1,
    owner: 'USER',
    owner_id: 'owner-1',
    type: 'EXPENSE',
    value: 200000,
  };

  it('SHOULD insert the rows ignoring duplicates AND advance the series', async () => {
    spies.queryRaw.mockResolvedValue([locked]);

    await setup.materialize(params);

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('FOR UPDATE');
    expect(spies.rowCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          occurrence_number: 2,
          paid: false,
          recurrence_id: 'recurrence-1',
        }),
      ],
      skipDuplicates: true,
    });
    expect(spies.recurrenceUpdate).toHaveBeenCalledWith({
      data: {
        last_generated_number: 3,
        next_occurrence_date: params.next_occurrence_date,
        status: 'ACTIVE',
      },
      where: { id: 'recurrence-1' },
    });
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD copy the projected flag of the series to the rows (spec 096)', async () => {
    spies.queryRaw.mockResolvedValue([{ ...locked, credit_card_id: 'card-1', projected: true }]);

    await setup.materialize({
      ...params,
      rows: [{ date: new Date('2026-11-05T00:00:00.000Z'), invoice_month: '2026-12', number: 2 }],
    });

    expect(spies.rowCreateMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({ projected: true }),
    );
    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('"projected"');
  });

  it('SHOULD lock the card BEFORE the series AND refresh the invoice totals of a card series (spec 090)', async () => {
    spies.recurrenceFindUnique.mockResolvedValue({ credit_card_id: 'card-1' });
    spies.queryRaw.mockResolvedValue([{ ...locked, account_id: null, credit_card_id: 'card-1' }]);

    await setup.materialize({
      ...params,
      rows: [{ date: new Date('2026-11-05T00:00:00.000Z'), invoice_month: '2026-12', number: 2 }],
    });

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('financial_credit_cards');
    expect(spies.queryRaw.mock.calls[1][0].sql).toContain('financial_recurrences');
    expect(spies.refreshInvoiceTotals).toHaveBeenCalledWith(expect.anything(), [
      { creditCardId: 'card-1', invoiceMonth: '2026-12' },
    ]);
  });

  it('SHOULD do nothing WHEN another read already advanced the series', async () => {
    spies.queryRaw.mockResolvedValue([{ ...locked, last_generated_number: 3 }]);

    await setup.materialize(params);

    expect(spies.rowCreateMany).not.toHaveBeenCalled();
    expect(spies.recurrenceUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD do nothing WHEN the series no longer exists', async () => {
    spies.queryRaw.mockResolvedValue([]);

    await setup.materialize(params);

    expect(spies.recurrenceUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD only move the series WHEN no row is due (all skipped)', async () => {
    spies.queryRaw.mockResolvedValue([locked]);

    await setup.materialize({ ...params, rows: [] });

    expect(spies.rowCreateMany).not.toHaveBeenCalled();
    expect(spies.recurrenceUpdate).toHaveBeenCalledTimes(1);
  });
});

describe('Method apply', () => {
  const base = {
    from_number: 5,
    row_patch: {},
    series_patch: {},
    source_id: 'recurrence-1',
  };
  const unpaid = { credit_card_id: null, id: 'row-5', invoice_month: null, paid: false };
  const paidRow = { credit_card_id: null, id: 'row-6', invoice_month: null, paid: true };

  beforeEach(() => {
    spies.recurrenceFindUnique.mockResolvedValue(mocks.source);
    spies.rowFindMany.mockResolvedValue([unpaid, paidRow]);
  });

  it('SHOULD answer 404 WHEN the series does not exist', async () => {
    spies.recurrenceFindUnique.mockResolvedValue(null);

    await expect(setup.apply(base)).rejects.toThrow('Not Found');
  });

  it('SHOULD patch the text of every row AND the value of the unpaid ones only', async () => {
    const id = await setup.apply({
      ...base,
      row_patch: { description: 'Rent 2', value: 220000 },
      series_patch: { value: 220000 },
    });

    expect(id).toBe('recurrence-1');
    expect(spies.rowUpdateMany).toHaveBeenNthCalledWith(1, {
      data: { category_id: undefined, description: 'Rent 2' },
      where: { id: { in: ['row-5', 'row-6'] } },
    });
    expect(spies.rowUpdateMany).toHaveBeenNthCalledWith(2, {
      data: { account_id: undefined, credit_card_id: undefined, value: 220000 },
      where: { id: { in: ['row-5'] } },
    });
    expect(spies.recurrenceUpdate).toHaveBeenCalledWith({
      data: { value: 220000 },
      where: { id: 'recurrence-1' },
    });
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD move the rows to the new series AND return its id', async () => {
    spies.recurrenceCreate.mockResolvedValue({ id: 'recurrence-2' });

    const id = await setup.apply({
      ...base,
      new_series: { ...mocks.accountParams, first_number: 5, skipped_numbers: [] },
      series_patch: { status: 'ENDED' },
    });

    expect(id).toBe('recurrence-2');
    expect(spies.rowUpdateMany).toHaveBeenCalledWith({
      data: { recurrence_id: 'recurrence-2' },
      where: { id: { in: ['row-5', 'row-6'] } },
    });
  });

  it('SHOULD change nothing on rows WHEN there are none from the number', async () => {
    spies.rowFindMany.mockResolvedValue([]);

    await setup.apply({ ...base, row_patch: { value: 1 } });

    expect(spies.rowUpdateMany).not.toHaveBeenCalled();
    expect(spies.recurrenceUpdate).toHaveBeenCalledTimes(1);
  });

  it('SHOULD move the invoice month only of editable card rows', async () => {
    spies.queryRaw.mockResolvedValue([]);
    spies.recurrenceFindUnique.mockResolvedValue({
      ...mocks.source,
      account_id: null,
      credit_card_id: 'card-1',
    });
    spies.paymentFindMany.mockResolvedValue([
      { credit_card_id: 'card-1', invoice_month: '2026-09' },
    ]);
    spies.rowFindMany.mockResolvedValue([
      { credit_card_id: 'card-1', id: 'open', invoice_month: '2026-10', paid: null },
      { credit_card_id: 'card-1', id: 'closed', invoice_month: '2026-09', paid: null },
    ]);

    await setup.apply({
      ...base,
      row_patch: {
        invoice_months: [
          { id: 'open', invoice_month: '2026-11' },
          { id: 'closed', invoice_month: '2026-11' },
        ],
      },
    });

    expect(spies.rowUpdate).not.toHaveBeenCalled();
    expect(spies.executeRaw).toHaveBeenCalledTimes(1);
    expect(spies.executeRaw.mock.calls[0][0].values).toEqual(['open', '2026-11']);
    expect(spies.executeRaw.mock.calls[0][0].strings.join('?')).toContain(
      'UPDATE "financial_transactions" AS t SET "invoice_month" = v."invoice_month"',
    );
  });

  it('SHOULD update the invoice months of many editable rows in ONE statement', async () => {
    spies.queryRaw.mockResolvedValue([]);
    spies.recurrenceFindUnique.mockResolvedValue({
      ...mocks.source,
      account_id: null,
      credit_card_id: 'card-1',
    });
    const rows = Array.from({ length: 60 }, (_, index) => ({
      credit_card_id: 'card-1',
      id: `row-${index}`,
      invoice_month: '2026-10',
      paid: null,
    }));
    spies.rowFindMany.mockResolvedValue(rows);

    await setup.apply({
      ...base,
      row_patch: {
        invoice_months: rows.map((row) => ({ id: row.id, invoice_month: '2026-11' })),
      },
    });

    expect(spies.executeRaw).toHaveBeenCalledTimes(1);
    expect(spies.rowUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD NOT run a statement WHEN no invoice month is editable', async () => {
    spies.queryRaw.mockResolvedValue([]);
    spies.recurrenceFindUnique.mockResolvedValue({
      ...mocks.source,
      account_id: null,
      credit_card_id: 'card-1',
    });
    spies.paymentFindMany.mockResolvedValue([
      { credit_card_id: 'card-1', invoice_month: '2026-09' },
    ]);
    spies.rowFindMany.mockResolvedValue([
      { credit_card_id: 'card-1', id: 'closed', invoice_month: '2026-09', paid: null },
    ]);

    await setup.apply({
      ...base,
      row_patch: { invoice_months: [{ id: 'closed', invoice_month: '2026-11' }] },
    });

    expect(spies.executeRaw).not.toHaveBeenCalled();
  });

  it('SHOULD delete the rows after the new end date', async () => {
    const after = new Date('2026-12-05T00:00:00.000Z');
    spies.rowFindMany.mockResolvedValueOnce([unpaid]).mockResolvedValueOnce([]);

    await setup.apply({ ...base, delete_after: after });

    expect(spies.rowDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['row-5'] } } });
    expect(spies.rowFindMany.mock.calls[0][0].where).toEqual({
      date: { gt: after },
      recurrence_id: 'recurrence-1',
    });
  });

  it('SHOULD refuse to shorten the end date over a paid row', async () => {
    spies.rowFindMany.mockResolvedValueOnce([paidRow]);

    await expect(
      setup.apply({ ...base, delete_after: new Date('2026-12-05T00:00:00.000Z') }),
    ).rejects.toThrow('Occurrences after the new end date are paid');
    expect(spies.rowDeleteMany).not.toHaveBeenCalled();
  });

  it('SHOULD replace the rows from the number with the regenerated ones, with the template of the series', async () => {
    spies.rowFindMany.mockResolvedValue([unpaid]);

    await setup.apply({
      ...base,
      replace_rows: [{ date: new Date('2026-11-05T00:00:00.000Z'), number: 5 }],
      series_patch: { description: 'Rent 2', value: 1 },
    });

    expect(spies.rowDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['row-5'] } } });
    expect(spies.rowCreateMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({
        description: 'Rent 2',
        occurrence_number: 5,
        recurrence_id: 'recurrence-1',
        value: 1,
      }),
    ]);
  });

  it('SHOULD use the new series as the template WHEN replacing into it', async () => {
    spies.rowFindMany.mockResolvedValue([unpaid]);
    spies.recurrenceCreate.mockResolvedValue({ id: 'recurrence-2' });

    await setup.apply({
      ...base,
      new_series: { ...mocks.accountParams, first_number: 5, skipped_numbers: [], value: 9 },
      replace_rows: [{ date: new Date('2026-11-05T00:00:00.000Z'), number: 5 }],
    });

    expect(spies.rowCreateMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({ recurrence_id: 'recurrence-2', value: 9 }),
    );
  });

  it('SHOULD keep projected on the replaced rows of a new series (spec 096)', async () => {
    spies.rowFindMany.mockResolvedValue([unpaid]);
    spies.recurrenceCreate.mockResolvedValue({ id: 'recurrence-2' });

    await setup.apply({
      ...base,
      new_series: {
        ...mocks.accountParams,
        first_number: 5,
        projected: true,
        skipped_numbers: [],
      },
      replace_rows: [{ date: new Date('2026-11-05T00:00:00.000Z'), number: 5 }],
    });

    expect(spies.rowCreateMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({ projected: true }),
    );
  });

  it('SHOULD refuse to replace WHEN an affected row is paid', async () => {
    await expect(
      setup.apply({ ...base, replace_rows: [{ date: new Date(), number: 5 }] }),
    ).rejects.toThrow('An occurrence is paid');
    expect(spies.rowDeleteMany).not.toHaveBeenCalled();
  });
});

describe('Method createOccurrence', () => {
  const params = {
    date: new Date('2027-03-05T00:00:00.000Z'),
    number: 7,
    recurrence_id: 'recurrence-1',
    value: 250000,
  };
  const created = {
    account_id: 'account-1',
    paid: false,
    type: 'EXPENSE',
    value: 250000,
  };

  beforeEach(() => {
    spies.recurrenceFindUnique.mockResolvedValue(mocks.source);
    spies.rowFindFirst.mockResolvedValue(null);
    spies.rowCreate.mockResolvedValue({ ...created, id: 'row-7' });
    spies.rowFindUniqueOrThrow.mockResolvedValue(created);
  });

  it('SHOULD create the numbered row with the edits over the template AND not advance the series', async () => {
    expect(await setup.createOccurrence({ ...params, description: 'Rent March' })).toBe(created);

    expect(spies.rowCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        account_id: 'account-1',
        description: 'Rent March',
        occurrence_number: 7,
        paid: false,
        recurrence_id: 'recurrence-1',
        value: 250000,
      }),
      include: expect.any(Object),
    });
    expect(spies.recurrenceUpdate).not.toHaveBeenCalled();
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD apply the ledger WHEN the new row is paid', async () => {
    spies.rowCreate.mockResolvedValue({ ...created, paid: true });

    await setup.createOccurrence({ ...params, paid: true });

    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: -250000 } },
      where: { id: 'account-1' },
    });
  });

  it('SHOULD refuse a number that already has a row (409)', async () => {
    spies.rowFindFirst.mockResolvedValue({ id: 'row-7' });

    await expect(setup.createOccurrence(params)).rejects.toThrow('Occurrence already exists');
    expect(spies.rowCreate).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a card row on a paid invoice', async () => {
    spies.recurrenceFindUnique.mockResolvedValue({
      ...mocks.source,
      account_id: null,
      credit_card_id: 'card-1',
    });
    spies.paymentFindFirst.mockResolvedValue({ id: 'payment-1' });

    await expect(setup.createOccurrence({ ...params, invoice_month: '2027-03' })).rejects.toThrow(
      'Invoice is paid',
    );
  });

  it('SHOULD answer 404 WHEN the series does not exist', async () => {
    spies.recurrenceFindUnique.mockResolvedValue(null);

    await expect(setup.createOccurrence(params)).rejects.toThrow('Not Found');
  });
});

describe('Method removeFrom', () => {
  const base = {
    confirm_paid: false,
    delete_series: true,
    detach_locked: true,
    from_number: 0,
    id: 'recurrence-1',
  };
  const unpaid = {
    account_id: 'account-1',
    credit_card_id: null,
    id: 'row-1',
    invoice_month: null,
    paid: false,
    type: 'EXPENSE',
    value: 100,
  };
  const paid = { ...unpaid, id: 'row-2', paid: true, value: 300 };

  beforeEach(() => {
    spies.recurrenceFindUnique.mockResolvedValue(mocks.source);
    spies.rowFindMany.mockResolvedValueOnce([unpaid, paid]).mockResolvedValueOnce([]);
  });

  it('SHOULD answer 404 WHEN the series does not exist', async () => {
    spies.recurrenceFindUnique.mockResolvedValue(null);

    await expect(setup.removeFrom(base)).rejects.toThrow('Not Found');
  });

  it('SHOULD answer 409 with the counts WHEN paid rows would go away without confirmation', async () => {
    await expect(setup.removeFrom(base)).rejects.toMatchObject({
      response: { detachedCount: 0, message: 'Paid occurrences', paidCount: 1, paidTotal: 300 },
      status: 409,
    });
    expect(spies.rowDeleteMany).not.toHaveBeenCalled();
    expect(spies.recurrenceDelete).not.toHaveBeenCalled();
  });

  it('SHOULD delete the rows, reverse the ledger of the paid ones AND delete the series WHEN confirmed', async () => {
    expect(await setup.removeFrom({ ...base, confirm_paid: true })).toEqual({
      deleted: 2,
      detached: 0,
    });

    expect(spies.rowDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['row-1', 'row-2'] } } });
    expect(spies.accountUpdate).toHaveBeenCalledTimes(1);
    expect(spies.accountUpdate).toHaveBeenCalledWith({
      data: { ledger_balance: { increment: 300 } },
      where: { id: 'account-1' },
    });
    expect(spies.recurrenceDelete).toHaveBeenCalledWith({ where: { id: 'recurrence-1' } });
  });

  it('SHOULD detach card rows in a paid invoice AND refunded rows, deleting the others', async () => {
    spies.queryRaw.mockResolvedValue([]);
    spies.recurrenceFindUnique.mockResolvedValue({
      ...mocks.source,
      account_id: null,
      credit_card_id: 'card-1',
    });
    spies.paymentFindMany.mockResolvedValue([
      { credit_card_id: 'card-1', invoice_month: '2026-09' },
    ]);
    spies.rowFindMany.mockReset();
    spies.rowFindMany
      .mockResolvedValueOnce([
        {
          ...unpaid,
          account_id: null,
          credit_card_id: 'card-1',
          id: 'in-paid',
          invoice_month: '2026-09',
          paid: null,
        },
        {
          ...unpaid,
          account_id: null,
          credit_card_id: 'card-1',
          id: 'refunded',
          invoice_month: '2026-10',
          paid: null,
        },
        {
          ...unpaid,
          account_id: null,
          credit_card_id: 'card-1',
          id: 'open',
          invoice_month: '2026-10',
          paid: null,
        },
      ])
      .mockResolvedValueOnce([{ refunded_transaction_id: 'refunded' }]);

    expect(await setup.removeFrom(base)).toEqual({ deleted: 1, detached: 2 });

    expect(spies.rowUpdateMany).toHaveBeenCalledWith({
      data: { occurrence_number: null, recurrence_id: null },
      where: { id: { in: ['in-paid', 'refunded'] } },
    });
    expect(spies.rowDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['open'] } } });
    expect(spies.accountUpdate).not.toHaveBeenCalled();
  });

  it('SHOULD refuse WHEN a row is in a paid invoice AND the scope does not detach', async () => {
    spies.recurrenceFindUnique.mockResolvedValue({
      ...mocks.source,
      account_id: null,
      credit_card_id: 'card-1',
    });
    spies.paymentFindMany.mockResolvedValue([
      { credit_card_id: 'card-1', invoice_month: '2026-09' },
    ]);
    spies.rowFindMany.mockReset();
    spies.rowFindMany
      .mockResolvedValueOnce([
        {
          ...unpaid,
          account_id: null,
          credit_card_id: 'card-1',
          invoice_month: '2026-09',
          paid: null,
        },
      ])
      .mockResolvedValueOnce([]);

    await expect(setup.removeFrom({ ...base, detach_locked: false })).rejects.toThrow(
      'An occurrence is in a paid invoice',
    );
  });

  it('SHOULD refuse with "Delete its refunds first" WHEN a refunded row would be deleted', async () => {
    spies.rowFindMany.mockReset();
    spies.rowFindMany
      .mockResolvedValueOnce([unpaid])
      .mockResolvedValueOnce([{ refunded_transaction_id: 'row-1' }]);

    await expect(setup.removeFrom({ ...base, detach_locked: false })).rejects.toThrow(
      'Delete its refunds first',
    );
  });

  it('SHOULD patch the series instead of deleting it (THIS_AND_NEXT) AND skip the delete WHEN no row is left', async () => {
    spies.rowFindMany.mockReset();
    spies.rowFindMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    expect(
      await setup.removeFrom({
        ...base,
        delete_series: false,
        from_number: 5,
        series_patch: { status: 'ENDED' },
      }),
    ).toEqual({ deleted: 0, detached: 0 });

    expect(spies.rowDeleteMany).not.toHaveBeenCalled();
    expect(spies.recurrenceDelete).not.toHaveBeenCalled();
    expect(spies.recurrenceUpdate).toHaveBeenCalledWith({
      data: { status: 'ENDED' },
      where: { id: 'recurrence-1' },
    });
  });

  it('SHOULD leave the series untouched WHEN it is neither deleted nor patched', async () => {
    spies.rowFindMany.mockReset();
    spies.rowFindMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    await setup.removeFrom({ ...base, delete_series: false });

    expect(spies.recurrenceUpdate).not.toHaveBeenCalled();
  });
});

describe('Method skipNumber', () => {
  it('SHOULD append the number under the series lock', async () => {
    await setup.skipNumber('recurrence-1', 4);

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('FOR UPDATE');
    expect(spies.recurrenceUpdate).toHaveBeenCalledWith({
      data: { skipped_numbers: { push: 4 } },
      where: { id: 'recurrence-1' },
    });
  });
});

describe('Method countBySource / exists', () => {
  it('SHOULD count the series of an account OR a card', async () => {
    spies.recurrenceCount.mockResolvedValue(2);

    expect(await setup.countBySource({ account_id: 'account-1' })).toBe(2);
    expect(spies.recurrenceCount).toHaveBeenCalledWith({
      where: { account_id: 'account-1', credit_card_id: undefined },
    });
  });

  it('SHOULD tell whether an owner has series', async () => {
    spies.recurrenceFindFirst
      .mockResolvedValueOnce({ id: 'recurrence-1' })
      .mockResolvedValueOnce(null);

    expect(await setup.exists({ owner: 'USER', owner_id: 'owner-1' })).toBe(true);
    expect(await setup.exists({ owner: 'USER', owner_id: 'owner-1' })).toBe(false);
    expect(spies.recurrenceFindFirst).toHaveBeenCalledWith({
      select: { id: true },
      where: { owner: 'USER', owner_id: 'owner-1' },
    });
  });
});

describe('Method removeFrom - rows left on another card', () => {
  it('SHOULD detach a row whose paid invoice is on the card the series had BEFORE a card change', async () => {
    spies.recurrenceFindUnique.mockResolvedValue({
      ...mocks.source,
      account_id: null,
      credit_card_id: 'card-B',
    });
    spies.paymentFindMany.mockResolvedValue([
      { credit_card_id: 'card-A', invoice_month: '2026-01' },
    ]);
    spies.rowFindMany.mockReset();
    spies.rowFindMany
      .mockResolvedValueOnce([
        {
          account_id: null,
          credit_card_id: 'card-A',
          id: 'old',
          invoice_month: '2026-01',
          paid: null,
          type: 'EXPENSE',
          value: 100,
        },
      ])
      .mockResolvedValueOnce([]);

    const result = await setup.removeFrom({
      confirm_paid: false,
      delete_series: true,
      detach_locked: true,
      from_number: 0,
      id: 'recurrence-1',
    });

    expect(result).toEqual({ deleted: 0, detached: 1 });
    expect(spies.paymentFindMany.mock.calls[0][0].where.credit_card_id.in.sort()).toEqual([
      'card-A',
      'card-B',
    ]);
  });
});

describe('currency (spec 040)', () => {
  it('SHOULD store the series currency on the series AND on every generated row', async () => {
    await setup.create({ ...mocks.accountParams, currency: 'USD' });

    expect(spies.rowCreateMany.mock.calls[0][0].data[0].currency).toBe('USD');
  });
});

describe('tags (spec 043)', () => {
  const tagLink = { position: 0, tag_id: 'tag-1' };

  it('SHOULD store the tags on the series AND copy them to the generated rows', async () => {
    spies.tagFindMany.mockResolvedValue([{ all_scopes: false, id: 'tag-1', name: 'fixo' }]);
    spies.recTagFindMany.mockResolvedValue([tagLink]);
    spies.rowFindMany.mockResolvedValue([{ id: 'row-1' }]);

    await setup.create({ ...mocks.accountParams, tag_names: ['Fixo'] });

    expect(spies.recTagCreateMany).toHaveBeenCalledWith({
      data: [{ position: 0, recurrence_id: 'recurrence-1', tag_id: 'tag-1' }],
    });
    expect(spies.trTagCreateMany).toHaveBeenCalledWith({
      data: [{ position: 0, tag_id: 'tag-1', transaction_id: 'row-1' }],
      skipDuplicates: true,
    });
  });

  it('SHOULD give the materialized rows the tags of the series, but not rows that already existed', async () => {
    spies.queryRaw.mockResolvedValue([
      {
        account_id: 'account-1',
        category_id: 'cat-1',
        credit_card_id: null,
        currency: 'BRL',
        description: 'Rent',
        last_generated_number: 1,
        owner: 'USER',
        owner_id: 'owner-1',
        type: 'EXPENSE',
        value: 200000,
      },
    ]);
    spies.recTagFindMany.mockResolvedValue([tagLink]);
    spies.rowFindMany
      .mockResolvedValueOnce([{ occurrence_number: 3 }])
      .mockResolvedValueOnce([{ id: 'row-2' }]);

    await setup.materialize({
      expected_last: 1,
      id: 'recurrence-1',
      last_generated_number: 3,
      next_occurrence_date: null,
      rows: [
        { date: new Date('2026-11-05T00:00:00.000Z'), number: 2 },
        { date: new Date('2026-12-05T00:00:00.000Z'), number: 3 },
      ],
      status: 'ACTIVE',
    });

    expect(spies.rowFindMany).toHaveBeenNthCalledWith(2, {
      select: { id: true },
      where: {
        occurrence_number: { in: [2] },
        recurrence_id: 'recurrence-1',
        tags: { none: {} },
      },
    });
    expect(spies.trTagCreateMany).toHaveBeenCalledWith({
      data: [{ position: 0, tag_id: 'tag-1', transaction_id: 'row-2' }],
      skipDuplicates: true,
    });
  });

  it('SHOULD give a made-real occurrence the series tags, or the given names', async () => {
    spies.recurrenceFindUnique.mockResolvedValue(mocks.source);
    spies.rowFindFirst.mockResolvedValue(null);
    spies.rowCreate.mockResolvedValue({
      account_id: 'account-1',
      id: 'row-7',
      paid: false,
      type: 'EXPENSE',
      value: 1,
    });
    spies.rowFindUniqueOrThrow.mockResolvedValue({ id: 'row-7' });
    spies.recTagFindMany.mockResolvedValue([tagLink]);
    spies.rowFindMany.mockResolvedValue([{ id: 'row-7' }]);
    const params = {
      date: new Date('2027-03-05T00:00:00.000Z'),
      number: 7,
      recurrence_id: 'recurrence-1',
    };

    await setup.createOccurrence(params);

    expect(spies.trTagCreateMany).toHaveBeenCalledWith({
      data: [{ position: 0, tag_id: 'tag-1', transaction_id: 'row-7' }],
      skipDuplicates: true,
    });

    spies.trTagCreateMany.mockClear();
    spies.tagCreate.mockResolvedValue({ id: 'tag-new' });
    await setup.createOccurrence({ ...params, number: 8, tag_names: ['novo'] });

    expect(spies.trTagCreateMany).toHaveBeenCalledWith({
      data: [{ position: 0, tag_id: 'tag-new', transaction_id: 'row-7' }],
    });
  });

  describe('Method apply', () => {
    const base = { from_number: 5, row_patch: {}, series_patch: {}, source_id: 'recurrence-1' };

    beforeEach(() => {
      spies.recurrenceFindUnique.mockResolvedValue(mocks.source);
    });

    it('SHOULD replace the tags of the series AND of its rows from the number on', async () => {
      spies.tagCreate.mockResolvedValue({ id: 'tag-new' });
      spies.rowFindMany.mockResolvedValue([{ credit_card_id: null, id: 'row-5', paid: false }]);

      await setup.apply({ ...base, tag_names: ['novo'] });

      expect(spies.recTagDeleteMany).toHaveBeenCalledWith({
        where: { recurrence_id: 'recurrence-1' },
      });
      expect(spies.recTagCreateMany).toHaveBeenCalledWith({
        data: [{ position: 0, recurrence_id: 'recurrence-1', tag_id: 'tag-new' }],
      });
      expect(spies.trTagCreateMany).toHaveBeenCalledWith({
        data: [{ position: 0, tag_id: 'tag-new', transaction_id: 'row-5' }],
      });
    });

    it('SHOULD give the new series the tags of the old one WHEN no names are sent', async () => {
      spies.recurrenceCreate.mockResolvedValue({ id: 'recurrence-2' });
      spies.recTagFindMany.mockResolvedValue([tagLink]);
      spies.rowFindMany.mockResolvedValue([]);

      await setup.apply({
        ...base,
        new_series: { ...mocks.accountParams, first_number: 5, skipped_numbers: [] },
      });

      expect(spies.recTagCreateMany).toHaveBeenCalledWith({
        data: [{ position: 0, recurrence_id: 'recurrence-2', tag_id: 'tag-1' }],
        skipDuplicates: true,
      });
    });

    it('SHOULD tag the regenerated rows with the series tags', async () => {
      spies.recTagFindMany.mockResolvedValue([tagLink]);
      spies.rowFindMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'new-row' }]);

      await setup.apply({
        ...base,
        replace_rows: [{ date: new Date('2026-12-05T00:00:00.000Z'), number: 5 }],
      });

      expect(spies.trTagCreateMany).toHaveBeenCalledWith({
        data: [{ position: 0, tag_id: 'tag-1', transaction_id: 'new-row' }],
        skipDuplicates: true,
      });
    });
  });
});

// Spec 188: the series a routine task drives.
describe('managed series (spec 188)', () => {
  it('SHOULD never hand a managed series to the materialization (findDue filters routine_managed)', async () => {
    spies.recurrenceFindMany.mockResolvedValue([]);

    await setup.findDue(owners, new Date('2026-10-31T00:00:00.000Z'));

    expect(JSON.stringify(spies.recurrenceFindMany.mock.calls[0][0].where)).toContain(
      '"routine_managed":false',
    );
  });

  it('SHOULD read the managed series of the tasks with ONE query AND none without tasks', async () => {
    spies.recurrenceFindMany.mockResolvedValue([{ id: 'series-1' }]);

    await expect(setup.findManagedByTaskIds([])).resolves.toEqual([]);
    expect(spies.recurrenceFindMany).not.toHaveBeenCalled();

    await setup.findManagedByTaskIds(['task-1', 'task-2']);

    expect(spies.recurrenceFindMany).toHaveBeenCalledTimes(1);
    expect(spies.recurrenceFindMany.mock.calls[0][0].where).toEqual({
      routine_managed: true,
      routine_task_id: { in: ['task-1', 'task-2'] },
    });
    expect(spies.recurrenceFindMany.mock.calls[0][0].orderBy).toEqual([
      { created_at: 'desc' },
      { id: 'asc' },
    ]);
  });

  it('SHOULD read the ACTIVE managed series of one task', async () => {
    spies.recurrenceFindFirst.mockResolvedValue({ id: 'series-1' });

    await setup.findActiveManagedByTaskId('task-1');

    expect(spies.recurrenceFindFirst.mock.calls[0][0].where).toEqual({
      routine_managed: true,
      routine_task_id: 'task-1',
      status: 'ACTIVE',
    });
  });

  it('SHOULD answer the highest real number AND the last real date of a series (0 and null without rows)', async () => {
    spies.aggregate.mockResolvedValue({
      _max: { date: new Date('2027-03-12T00:00:00.000Z'), occurrence_number: 4 },
    });
    await expect(setup.findRealStats('series-1')).resolves.toEqual({
      highest_number: 4,
      last_date: new Date('2027-03-12T00:00:00.000Z'),
    });

    spies.aggregate.mockResolvedValue({ _max: { date: null, occurrence_number: null } });
    await expect(setup.findRealStats('series-1')).resolves.toEqual({
      highest_number: 0,
      last_date: null,
    });
  });

  it('SHOULD update the series in place under its lock AND set the tags only WHEN named', async () => {
    spies.recurrenceUpdate.mockResolvedValue({ owner: 'USER', owner_id: 'owner-1' });

    await setup.updateManaged({
      id: 'series-1',
      patch: { first_number: 3, next_occurrence_date: new Date('2027-09-12T00:00:00.000Z') },
    });

    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    expect(spies.recurrenceUpdate).toHaveBeenCalledWith({
      data: { first_number: 3, next_occurrence_date: new Date('2027-09-12T00:00:00.000Z') },
      select: { owner: true, owner_id: true },
      where: { id: 'series-1' },
    });
    expect(spies.recTagDeleteMany).not.toHaveBeenCalled();

    await setup.updateManaged({ id: 'series-1', patch: {}, tag_names: [] });

    expect(spies.recTagDeleteMany).toHaveBeenCalled();
  });

  it('SHOULD end the ACTIVE series on the date of their last real row, with the reason, AND release them on demand', async () => {
    spies.recurrenceFindMany.mockResolvedValue([
      { id: 'a', owner_id: 'owner-1', routine_ended_reason: null, status: 'ACTIVE' },
      { id: 'b', owner_id: 'owner-1', routine_ended_reason: 'PLAN_REMOVED', status: 'ENDED' },
    ]);
    spies.aggregate.mockResolvedValue({ _max: { date: new Date('2027-03-12T00:00:00.000Z') } });

    const result = await setup.endManaged({
      reason: 'TASK_ARCHIVED',
      release: true,
      routine_ids: [],
      task_ids: ['task-1'],
    });

    expect(spies.recurrenceFindMany.mock.calls[0][0].where).toEqual({
      OR: [{ routine_task_id: { in: ['task-1'] } }],
      routine_managed: true,
    });
    expect(spies.recurrenceUpdate).toHaveBeenNthCalledWith(1, {
      data: {
        end_date: new Date('2027-03-12T00:00:00.000Z'),
        next_occurrence_date: null,
        routine_ended_reason: 'TASK_ARCHIVED',
        routine_managed: false,
        status: 'ENDED',
      },
      where: { id: 'a' },
    });
    expect(spies.recurrenceUpdate).toHaveBeenNthCalledWith(2, {
      data: { routine_managed: false },
      where: { id: 'b' },
    });
    expect(result).toEqual({ ended: 1, ownerIds: ['owner-1'] });
  });

  it('SHOULD keep the dates of a series with no real row AND touch nothing without tasks or routines', async () => {
    spies.recurrenceFindMany.mockResolvedValue([
      { id: 'a', owner_id: 'owner-1', routine_ended_reason: null, status: 'ACTIVE' },
    ]);
    spies.aggregate.mockResolvedValue({ _max: { date: null } });

    await setup.endManaged({
      reason: 'PLAN_REMOVED',
      release: false,
      routine_ids: ['r-1'],
      task_ids: [],
    });

    expect(spies.recurrenceUpdate.mock.calls[0][0].data).toEqual({
      next_occurrence_date: null,
      routine_ended_reason: 'PLAN_REMOVED',
      status: 'ENDED',
    });

    spies.recurrenceFindMany.mockClear();
    await expect(
      setup.endManaged({ reason: 'PLAN_REMOVED', release: false, routine_ids: [], task_ids: [] }),
    ).resolves.toEqual({ ended: 0, ownerIds: [] });
    expect(spies.recurrenceFindMany).not.toHaveBeenCalled();
  });

  it('SHOULD create the series at its open position WITH the routine link', async () => {
    await setup.create({
      ...mocks.accountParams,
      first_number: 4,
      routine_id: 'routine-1',
      routine_managed: true,
      routine_task_id: 'task-1',
      rows: [],
      skipped_numbers: [9],
    });

    expect(spies.recurrenceCreate.mock.calls[0][0].data).toMatchObject({
      first_number: 4,
      routine_id: 'routine-1',
      routine_managed: true,
      routine_task_id: 'task-1',
      skipped_numbers: [9],
    });
  });
});
