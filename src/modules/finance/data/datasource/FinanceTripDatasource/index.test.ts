import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

import { FinanceTripDatasource } from './index';

const models = [
  'financialInstallmentPlan',
  'financialRecurrence',
  'financialSplit',
  'financialTransfer',
  'financialTransaction',
] as const;
const client: Record<string, unknown> = {
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
  trip: { findMany: jest.fn() },
};

for (const model of models) {
  client[model] = {
    count: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
  };
}

const db = client as {
  $queryRaw: jest.Mock;
  $transaction: jest.Mock;
  trip: { findMany: jest.Mock };
} & Record<(typeof models)[number], Record<string, jest.Mock>>;
let setup: FinanceTripDatasource;

function updated(model: (typeof models)[number]) {
  return db[model].updateMany;
}

beforeEach(async () => {
  jest.resetAllMocks();
  db.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) => callback(db));

  for (const model of models) {
    db[model].updateMany.mockResolvedValue({ count: 1 });
  }

  const module = await Test.createTestingModule({
    providers: [FinanceTripDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(FinanceTripDatasource);
});

describe('findPopularCategoryIds', () => {
  it('SHOULD group the rows of the other trips of the owner by category, most used first', async () => {
    db.financialTransaction.groupBy = jest.fn().mockResolvedValue([{ category_id: 'food' }]);

    await expect(
      setup.findPopularCategoryIds({
        excludeTripId: 't1',
        limit: 8,
        owner: 'USER' as never,
        ownerId: 'user-id',
      }),
    ).resolves.toEqual(['food']);
    expect(db.financialTransaction.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['category_id'],
        take: 8,
        where: {
          trip: {
            id: { not: 't1' },
            owner: 'USER',
            owner_id: 'user-id',
            status: { not: 'CANCELLED' },
          },
        },
      }),
    );
  });
});

describe('countRows / findRows / findRowById', () => {
  it('SHOULD count AND read the rows of the trip', async () => {
    db.financialTransaction.count.mockResolvedValue(3);
    db.financialTransaction.findMany.mockResolvedValue([{ id: 'r' }]);
    db.financialTransaction.findFirst.mockResolvedValue({ id: 'r' });

    await expect(setup.countRows('t1')).resolves.toBe(3);
    await expect(setup.findRows('t1')).resolves.toEqual([{ id: 'r' }]);
    await expect(setup.findRowById('t1', 'r')).resolves.toEqual({ id: 'r' });
    expect(db.financialTransaction.count).toHaveBeenCalledWith({ where: { trip_id: 't1' } });
    expect(db.financialTransaction.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'r', trip_id: 't1' } }),
    );
  });
});

describe('findRowsByTrips (spec 148)', () => {
  it('SHOULD read the rows of every trip in ONE query', async () => {
    db.financialTransaction.findMany.mockResolvedValue([{ id: 'r', trip_id: 't1' }]);

    await expect(setup.findRowsByTrips(['t1', 't2'])).resolves.toEqual([
      { id: 'r', trip_id: 't1' },
    ]);
    expect(db.financialTransaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { trip_id: { in: ['t1', 't2'] } } }),
    );
  });
});

describe('findCandidates (spec 144 rules 11 and 12)', () => {
  const params = {
    from: '2027-01-01',
    limit: 30,
    owners: [{ owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
    to: '2027-03-01',
  };

  it('SHOULD read one page of groups in ONE statement', async () => {
    db.$queryRaw.mockResolvedValue([{ group_id: 'g1' }]);

    await expect(setup.findCandidates(params)).resolves.toEqual([{ group_id: 'g1' }]);
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD accept a search text AND a cursor', async () => {
    db.$queryRaw.mockResolvedValue([]);

    await setup.findCandidates({ ...params, cursor: '2027-02-01|g9', q: 'Hotel_%' });

    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
  });
});

describe('findGroups', () => {
  it('SHOULD describe every kind of group in one round', async () => {
    db.financialTransaction.findMany
      .mockResolvedValueOnce([
        {
          category: { system_key: 'INVOICE_PAYMENT' },
          external_lock: null,
          id: 'single',
          owner: 'USER',
          owner_id: 'u1',
          stock_purchase_id: null,
          trip_id: null,
        },
        {
          category: { system_key: 'TRANSFER_FEE' },
          external_lock: 'INVESTMENT',
          id: 'fee',
          owner: 'USER',
          owner_id: 'u1',
          stock_purchase_id: 'sp',
          trip_id: 'other',
        },
      ])
      .mockResolvedValueOnce([
        { owner: 'FAMILY', owner_id: 'f1', transfer_id: 'tr1', trip_id: null },
      ]);
    db.financialInstallmentPlan.findMany.mockResolvedValue([
      { id: 'plan', owner: 'FAMILY', owner_id: 'f1', trip_id: null },
    ]);
    db.financialRecurrence.findMany.mockResolvedValue([
      { id: 'series', owner: 'FAMILY', owner_id: 'f1', trip_id: 'trip' },
    ]);
    db.financialSplit.findMany.mockResolvedValue([
      { id: 'split', owner: 'FAMILY', owner_id: 'f1', stock_purchase_id: 'sp', trip_id: null },
    ]);
    db.financialTransfer.findMany.mockResolvedValue([{ id: 'tr1', trip_id: 'trip' }]);

    const groups = await setup.findGroups([
      { group_id: 'single', group_type: 'SINGLE' },
      { group_id: 'fee', group_type: 'SINGLE' },
      { group_id: 'plan', group_type: 'INSTALLMENT_PLAN' },
      { group_id: 'series', group_type: 'RECURRENCE' },
      { group_id: 'split', group_type: 'SPLIT' },
      { group_id: 'tr1', group_type: 'TRANSFER' },
    ]);
    const byId = Object.fromEntries(groups.map((group) => [group.group_id, group]));

    expect(byId.single).toMatchObject({ external_lock: false, system_row: true });
    expect(byId.fee).toMatchObject({
      external_lock: true,
      stock_purchase: true,
      system_row: false,
    });
    expect(byId.plan).toMatchObject({ system_row: false, trip_id: null });
    expect(byId.series.trip_id).toBe('trip');
    expect(byId.split.stock_purchase).toBe(true);
    expect(byId.tr1).toMatchObject({ group_type: 'TRANSFER', trip_id: 'trip' });
  });

  it('SHOULD skip the reads of the kinds that are not asked', async () => {
    await expect(setup.findGroups([])).resolves.toEqual([]);
    expect(db.financialTransaction.findMany).not.toHaveBeenCalled();
  });
});

describe('linkGroups (spec 144 rules 2 and 13)', () => {
  it('SHOULD link the header and the rows of every kind in ONE transaction', async () => {
    db.financialTransaction.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 11 });

    const rows = await setup.linkGroups('t1', [
      { group_id: 'plan', group_type: 'INSTALLMENT_PLAN' },
      { group_id: 'series', group_type: 'RECURRENCE' },
      { group_id: 'split', group_type: 'SPLIT' },
      { group_id: 'tr', group_type: 'TRANSFER' },
      { group_id: 'one', group_type: 'SINGLE' },
    ]);

    expect(rows).toBe(12);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(updated('financialInstallmentPlan')).toHaveBeenCalledWith({
      data: { trip_id: 't1' },
      where: { id: { in: ['plan'] }, trip_id: null },
    });
    expect(updated('financialTransfer')).toHaveBeenCalledWith({
      data: { trip_id: 't1' },
      where: { recurrence_id: { in: ['series'] }, trip_id: null },
    });
    expect(updated('financialTransaction')).toHaveBeenLastCalledWith({
      data: { trip_id: 't1' },
      where: {
        OR: expect.arrayContaining([
          { installment_plan_id: { in: ['plan'] } },
          { split_id: { in: ['split'] } },
          { transfer_id: { in: ['tr'] } },
          { transfer: { recurrence_id: { in: ['series'] } } },
        ]),
        trip_id: null,
      },
    });
  });

  it('SHOULD answer null AND write nothing WHEN a header got a trip meanwhile', async () => {
    db.financialInstallmentPlan.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      setup.linkGroups('t1', [{ group_id: 'plan', group_type: 'INSTALLMENT_PLAN' }]),
    ).resolves.toBeNull();
    expect(updated('financialTransaction')).not.toHaveBeenCalled();
  });

  it('SHOULD answer null WHEN a single row got a trip meanwhile AND rethrow other errors', async () => {
    db.financialTransaction.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      setup.linkGroups('t1', [{ group_id: 'one', group_type: 'SINGLE' }]),
    ).resolves.toBeNull();

    db.$transaction.mockRejectedValueOnce(new Error('boom'));

    await expect(
      setup.linkGroups('t1', [{ group_id: 'one', group_type: 'SINGLE' }]),
    ).rejects.toThrow('boom');
  });
});

describe('unlinkRow (spec 144 rule 14)', () => {
  function row(overrides: Record<string, unknown>) {
    db.financialTransaction.findFirst.mockResolvedValue({
      id: 'r1',
      installment_number: null,
      installment_plan_id: null,
      occurrence_number: null,
      recurrence_id: null,
      split_id: null,
      transfer_id: null,
      ...overrides,
    });
  }

  it('SHOULD answer false WHEN the row is not linked to the trip', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(null);

    await expect(setup.unlinkRow('t1', 'r1', 'ALL')).resolves.toBe(false);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('SHOULD clear a single row', async () => {
    row({});

    await expect(setup.unlinkRow('t1', 'r1', 'ALL')).resolves.toBe(true);
    expect(updated('financialTransaction')).toHaveBeenCalledWith({
      data: { trip_booking_id: null, trip_id: null },
      where: { id: 'r1' },
    });
  });

  it('SHOULD clear a split whole', async () => {
    row({ split_id: 's1' });

    await setup.unlinkRow('t1', 'r1', 'ONLY_THIS');

    expect(updated('financialSplit')).toHaveBeenCalledWith({
      data: { trip_booking_id: null, trip_id: null },
      where: { id: 's1', trip_id: 't1' },
    });
    expect(updated('financialTransaction')).toHaveBeenCalledWith({
      data: { trip_booking_id: null, trip_id: null },
      where: { split_id: 's1', trip_id: 't1' },
    });
  });

  it('SHOULD clear a transfer whole', async () => {
    row({ transfer_id: 'tr1' });

    await setup.unlinkRow('t1', 'r1', 'ALL');

    expect(updated('financialTransfer')).toHaveBeenCalledWith({
      data: { trip_id: null },
      where: { id: 'tr1', trip_id: 't1' },
    });
  });

  it.each([
    ['ALL', { id: 'p1', trip_id: 't1' }, { installment_plan_id: 'p1', trip_id: 't1' }],
    [
      'THIS_AND_NEXT',
      undefined,
      { installment_number: { gte: 3 }, installment_plan_id: 'p1', trip_id: 't1' },
    ],
    ['ONLY_THIS', undefined, { id: 'r1' }],
  ])('SHOULD clear an installment row with the scope %s', async (scope, header, rows) => {
    row({ installment_number: 3, installment_plan_id: 'p1' });

    await setup.unlinkRow('t1', 'r1', scope);

    if (header) {
      expect(updated('financialInstallmentPlan')).toHaveBeenCalledWith({
        data: { trip_booking_id: null, trip_id: null },
        where: header,
      });
    } else {
      expect(updated('financialInstallmentPlan')).not.toHaveBeenCalled();
    }

    expect(updated('financialTransaction')).toHaveBeenCalledWith({
      data: { trip_booking_id: null, trip_id: null },
      where: rows,
    });
  });

  it.each([
    ['ALL', true, { recurrence_id: 's1', trip_id: 't1' }],
    ['THIS_AND_NEXT', true, { occurrence_number: { gte: 2 }, recurrence_id: 's1', trip_id: 't1' }],
    ['ONLY_THIS', false, { id: 'r1' }],
  ])('SHOULD clear a series row with the scope %s', async (scope, clearsSeries, rows) => {
    row({ occurrence_number: 2, recurrence_id: 's1' });

    await setup.unlinkRow('t1', 'r1', scope);

    expect(updated('financialRecurrence')).toHaveBeenCalledTimes(clearsSeries ? 1 : 0);
    expect(updated('financialTransaction')).toHaveBeenCalledWith({
      data: { trip_booking_id: null, trip_id: null },
      where: rows,
    });
  });
});

describe('unlinkUserFromFamilyTrips (spec 144 section 4)', () => {
  it('SHOULD clear the personal links of the user in the trips of the family', async () => {
    db.trip.findMany.mockResolvedValue([{ id: 't1' }]);
    db.financialTransaction.updateMany.mockResolvedValue({ count: 5 });

    await expect(setup.unlinkUserFromFamilyTrips('u1', 'f1')).resolves.toBe(5);
    expect(updated('financialSplit')).toHaveBeenCalledWith({
      data: { trip_booking_id: null, trip_id: null },
      where: { owner: 'USER', owner_id: 'u1', trip_id: { in: ['t1'] } },
    });
  });

  it('SHOULD do nothing WHEN the family has no trip', async () => {
    db.trip.findMany.mockResolvedValue([]);

    await expect(setup.unlinkUserFromFamilyTrips('u1', 'f1')).resolves.toBe(0);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('linkGroups to a booking (spec 151 rule 13)', () => {
  it('SHOULD write the booking too AND accept a group already in the trip without booking', async () => {
    db.financialTransaction.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 4 });

    const rows = await setup.linkGroups(
      't1',
      [
        { group_id: 'plan', group_type: 'INSTALLMENT_PLAN' },
        { group_id: 'tr', group_type: 'TRANSFER' },
        { group_id: 'one', group_type: 'SINGLE' },
      ],
      'b1',
    );

    const eligible = { OR: [{ trip_id: null }, { trip_booking_id: null, trip_id: 't1' }] };

    expect(rows).toBe(5);
    expect(updated('financialInstallmentPlan')).toHaveBeenCalledWith({
      data: { trip_booking_id: 'b1', trip_id: 't1' },
      where: { id: { in: ['plan'] }, ...eligible },
    });
    expect(updated('financialTransfer')).toHaveBeenCalledWith({
      data: { trip_id: 't1' },
      where: { id: { in: ['tr'] }, trip_id: null },
    });
    expect(updated('financialTransaction')).toHaveBeenLastCalledWith({
      data: { trip_booking_id: 'b1', trip_id: 't1' },
      where: {
        AND: [
          { OR: [{ installment_plan_id: { in: ['plan'] } }, { transfer_id: { in: ['tr'] } }] },
          eligible,
        ],
      },
    });
  });
});

describe('unlinkBookingGroup (spec 151 rule 13)', () => {
  it.each([
    ['INSTALLMENT_PLAN', ['financialInstallmentPlan', 'financialTransaction']],
    ['RECURRENCE', ['financialRecurrence', 'financialSplit', 'financialTransaction']],
    ['SPLIT', ['financialSplit', 'financialTransaction']],
    ['SINGLE', ['financialTransaction']],
  ] as const)('SHOULD clear only the booking of a %s and its rows', async (groupType, models) => {
    await setup.unlinkBookingGroup('b1', { group_id: 'g1', group_type: groupType });

    for (const model of models) {
      expect(updated(model)).toHaveBeenCalledWith({
        data: { trip_booking_id: null },
        where: expect.objectContaining({ trip_booking_id: 'b1' }),
      });
    }
    expect(updated('financialTransfer')).not.toHaveBeenCalled();
  });
});
