import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { FinanceRoutineDatasource } from './index';

const models = [
  'financialInstallmentPlan',
  'financialRecurrence',
  'financialSplit',
  'financialTransaction',
] as const;
const client: Record<string, unknown> = {
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
  routine: { findMany: jest.fn() },
};

for (const model of models) {
  client[model] = {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    groupBy: jest.fn(),
    updateMany: jest.fn(),
  };
}

const db = client as { $queryRaw: jest.Mock; $transaction: jest.Mock } & Record<
  (typeof models)[number],
  Record<string, jest.Mock>
>;
let setup: FinanceRoutineDatasource;

function linkedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'row-2',
    installment_number: null,
    installment_plan_id: null,
    occurrence_number: null,
    recurrence_id: null,
    split_id: null,
    ...overrides,
  };
}
function updated(model: (typeof models)[number]) {
  return db[model].updateMany;
}
function written(model: (typeof models)[number]): { data: unknown; where: unknown }[] {
  return updated(model).mock.calls.map((call) => call[0] as { data: unknown; where: unknown });
}

beforeEach(async () => {
  jest.resetAllMocks();
  db.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) => callback(db));
  db.$queryRaw.mockResolvedValue([]);

  for (const model of models) {
    db[model].updateMany.mockResolvedValue({ count: 1 });
    db[model].findMany.mockResolvedValue([]);
  }

  const module = await Test.createTestingModule({
    providers: [FinanceRoutineDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(FinanceRoutineDatasource);
});

describe('linkGroups', () => {
  it('SHOULD lock the rows first AND write plan and installments in ONE transaction', async () => {
    db.financialInstallmentPlan.findMany.mockResolvedValue([{ routine_id: null }]);
    db.financialTransaction.updateMany.mockResolvedValue({ count: 3 });

    await expect(
      setup.linkGroups('r1', 't1', [{ group_id: 'plan-1', group_type: 'INSTALLMENT_PLAN' }]),
    ).resolves.toEqual({ linked: 3, moved: 0 });

    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.$queryRaw.mock.calls[0][0].sql).toContain('FOR UPDATE');
    expect(db.$queryRaw.mock.calls[0][0].sql).toContain('ORDER BY "id"');
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      updated('financialInstallmentPlan').mock.invocationCallOrder[0],
    );
    expect(written('financialInstallmentPlan')).toEqual([
      { data: { routine_id: 'r1', routine_task_id: 't1' }, where: { id: { in: ['plan-1'] } } },
    ]);
    expect(written('financialTransaction')[0].where).toEqual({
      OR: [{ installment_plan_id: { in: ['plan-1'] } }],
    });
  });

  it('SHOULD link the series, its splits and its materialized rows', async () => {
    await setup.linkGroups('r1', null, [{ group_id: 'series-1', group_type: 'RECURRENCE' }]);

    expect(written('financialRecurrence')[0].data).toEqual({
      routine_id: 'r1',
      routine_task_id: null,
    });
    expect(written('financialSplit')[0].where).toEqual({ recurrence_id: { in: ['series-1'] } });
    expect(written('financialTransaction')[0].where).toEqual({
      OR: [
        { recurrence_id: { in: ['series-1'] } },
        { split: { recurrence_id: { in: ['series-1'] } } },
      ],
    });
  });

  it('SHOULD link a split header and its parts', async () => {
    await setup.linkGroups('r1', null, [{ group_id: 'split-1', group_type: 'SPLIT' }]);

    expect(written('financialSplit')[0].where).toEqual({ id: { in: ['split-1'] } });
    expect(written('financialTransaction')[0].where).toEqual({
      OR: [{ split_id: { in: ['split-1'] } }],
    });
  });

  it('SHOULD link single rows and count the groups that left another routine as moved', async () => {
    db.financialTransaction.findMany.mockResolvedValue([
      { routine_id: 'other' },
      { routine_id: 'r1' },
      { routine_id: null },
    ]);
    db.financialSplit.findMany.mockResolvedValue([{ routine_id: 'other-2' }]);

    await expect(
      setup.linkGroups('r1', null, [
        { group_id: 'a', group_type: 'SINGLE' },
        { group_id: 'b', group_type: 'SINGLE' },
        { group_id: 'c', group_type: 'SINGLE' },
        { group_id: 'split-1', group_type: 'SPLIT' },
      ]),
    ).resolves.toEqual({ linked: 1, moved: 2 });
  });

  it('SHOULD write nothing WHEN no group is given', async () => {
    await expect(setup.linkGroups('r1', null, [])).resolves.toEqual({ linked: 0, moved: 0 });
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });

  it('SHOULD never write the task without the routine AND never delete', async () => {
    await setup.linkGroups('r1', 't1', [
      { group_id: 'a', group_type: 'SINGLE' },
      { group_id: 'p', group_type: 'INSTALLMENT_PLAN' },
      { group_id: 's', group_type: 'RECURRENCE' },
      { group_id: 'x', group_type: 'SPLIT' },
    ]);

    for (const model of models) {
      for (const call of written(model)) {
        expect(call.data).toHaveProperty('routine_id', 'r1');
      }
      expect(db[model]).not.toHaveProperty('delete');
    }
  });
});

describe('findGroups', () => {
  it('SHOULD describe every kind of group with its routine and flags', async () => {
    db.financialTransaction.findMany.mockResolvedValue([
      {
        category: { system_key: 'TRANSFER_OUT' },
        external_lock: null,
        id: 'single',
        owner: 'USER',
        owner_id: 'u1',
        routine: { name: 'Pet' },
        routine_id: 'r9',
        stock_purchase_id: null,
        transfer_id: 'tr-1',
      },
      {
        category: { system_key: 'INVOICE_PAYMENT' },
        external_lock: 'LOCK',
        id: 'system',
        owner: 'USER',
        owner_id: 'u1',
        routine: null,
        routine_id: null,
        stock_purchase_id: 'sp-1',
        transfer_id: null,
      },
    ]);
    db.financialInstallmentPlan.findMany.mockResolvedValue([
      { id: 'plan', owner: 'FAMILY', owner_id: 'f1', routine: null, routine_id: null },
    ]);
    db.financialRecurrence.findMany.mockResolvedValue([
      {
        id: 'series',
        owner: 'FAMILY',
        owner_id: 'f1',
        routine: null,
        routine_id: null,
        to_account_id: 'acc',
      },
    ]);
    db.financialSplit.findMany.mockResolvedValue([
      {
        id: 'split',
        owner: 'FAMILY',
        owner_id: 'f1',
        routine: null,
        routine_id: null,
        stock_purchase_id: 'sp',
      },
    ]);

    const groups = await setup.findGroups([
      { group_id: 'single', group_type: 'SINGLE' },
      { group_id: 'system', group_type: 'SINGLE' },
      { group_id: 'plan', group_type: 'INSTALLMENT_PLAN' },
      { group_id: 'series', group_type: 'RECURRENCE' },
      { group_id: 'split', group_type: 'SPLIT' },
    ]);

    expect(
      groups.map((group) => [
        group.group_id,
        group.transfer,
        group.system_row,
        group.stock_purchase,
        group.external_lock,
      ]),
    ).toEqual([
      ['single', true, false, false, false],
      ['system', false, true, true, true],
      ['plan', false, false, false, false],
      ['series', true, false, false, false],
      ['split', false, false, true, false],
    ]);
    expect(groups[0]).toMatchObject({ routine_id: 'r9', routine_name: 'Pet' });
  });

  it('SHOULD read nothing for kinds that were not asked', async () => {
    await expect(setup.findGroups([])).resolves.toEqual([]);
    expect(db.financialTransaction.findMany).not.toHaveBeenCalled();
    expect(db.financialInstallmentPlan.findMany).not.toHaveBeenCalled();
  });
});

describe('findRowById', () => {
  it('SHOULD read only a row linked to the routine', async () => {
    db.financialTransaction.findFirst.mockResolvedValue({ id: 'row-1' });

    await setup.findRowById('r1', 'row-1');

    expect(db.financialTransaction.findFirst.mock.calls[0][0].where).toEqual({
      id: 'row-1',
      routine_id: 'r1',
    });
  });
});

describe('unlinkRow', () => {
  const cleared = { routine_id: null, routine_task_id: null };

  it('SHOULD do nothing WHEN the row is not linked to the routine', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(null);

    await setup.unlinkRow('r1', 'row-1', 'ALL');

    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('SHOULD clear a single row with the task', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(linkedRow());

    await setup.unlinkRow('r1', 'row-2', 'ALL');

    expect(written('financialTransaction')).toEqual([
      { data: cleared, where: { id: 'row-2', routine_id: 'r1' } },
    ]);
  });

  it('SHOULD clear row 2 and later installments of a plan of 3 and leave row 1 AND the plan', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ installment_number: 2, installment_plan_id: 'plan-1' }),
    );

    await setup.unlinkRow('r1', 'row-2', 'THIS_AND_NEXT');

    expect(written('financialTransaction')).toEqual([
      {
        data: cleared,
        where: { installment_number: { gte: 2 }, installment_plan_id: 'plan-1', routine_id: 'r1' },
      },
    ]);
    expect(updated('financialInstallmentPlan')).not.toHaveBeenCalled();
  });

  it('SHOULD clear the plan and every installment with ALL, only the row with ONLY_THIS', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ installment_number: 2, installment_plan_id: 'plan-1' }),
    );

    await setup.unlinkRow('r1', 'row-2', 'ALL');
    expect(written('financialInstallmentPlan')).toEqual([
      { data: cleared, where: { id: 'plan-1', routine_id: 'r1' } },
    ]);
    expect(written('financialTransaction')[0].where).toEqual({
      installment_plan_id: 'plan-1',
      routine_id: 'r1',
    });

    jest.clearAllMocks();
    db.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) => callback(db));
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ installment_number: 2, installment_plan_id: 'plan-1' }),
    );
    db.financialTransaction.updateMany.mockResolvedValue({ count: 1 });
    await setup.unlinkRow('r1', 'row-2', 'ONLY_THIS');
    expect(written('financialTransaction')[0].where).toEqual({ id: 'row-2', routine_id: 'r1' });
  });

  it('SHOULD end the link of the series from this occurrence on with THIS_AND_NEXT', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ occurrence_number: 5, recurrence_id: 'series-1' }),
    );

    await setup.unlinkRow('r1', 'row-5', 'THIS_AND_NEXT');

    expect(written('financialRecurrence')).toEqual([
      { data: cleared, where: { id: 'series-1', routine_id: 'r1' } },
    ]);
    expect(written('financialTransaction')[0].where).toEqual({
      occurrence_number: { gte: 5 },
      recurrence_id: 'series-1',
      routine_id: 'r1',
    });
  });

  it('SHOULD act on the whole split whatever the scope', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(linkedRow({ split_id: 'split-1' }));

    await setup.unlinkRow('r1', 'row-2', 'ONLY_THIS');

    expect(written('financialSplit')).toEqual([
      { data: cleared, where: { id: 'split-1', routine_id: 'r1' } },
    ]);
    expect(written('financialTransaction')[0].where).toEqual({
      routine_id: 'r1',
      split_id: 'split-1',
    });
  });

  it('SHOULD never delete a transaction AND never write the task without clearing the routine', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ occurrence_number: 1, recurrence_id: 'series-1' }),
    );

    await setup.unlinkRow('r1', 'row-1', 'ALL');

    for (const model of models) {
      expect(db[model]).not.toHaveProperty('delete');
      expect(db[model]).not.toHaveProperty('deleteMany');
      for (const call of written(model)) {
        expect(call.data).toEqual(cleared);
      }
    }
  });
});

describe('updateRowTask', () => {
  it('SHOULD answer 0 WHEN the row is not linked to the routine', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(null);

    await expect(setup.updateRowTask('r1', 'row-1', 't1', 'ALL')).resolves.toBe(0);
  });

  it('SHOULD keep the routine AND move the series header AND later rows with THIS_AND_NEXT', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ occurrence_number: 3, recurrence_id: 'series-1' }),
    );
    db.financialTransaction.updateMany.mockResolvedValue({ count: 4 });

    await expect(setup.updateRowTask('r1', 'row-3', 't2', 'THIS_AND_NEXT')).resolves.toBe(4);

    expect(written('financialRecurrence')).toEqual([
      { data: { routine_task_id: 't2' }, where: { id: 'series-1', routine_id: 'r1' } },
    ]);
    expect(written('financialTransaction')).toEqual([
      {
        data: { routine_task_id: 't2' },
        where: { occurrence_number: { gte: 3 }, recurrence_id: 'series-1', routine_id: 'r1' },
      },
    ]);
  });

  it('SHOULD clear only the task with null AND leave a plan header alone on THIS_AND_NEXT', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ installment_number: 2, installment_plan_id: 'plan-1' }),
    );

    await setup.updateRowTask('r1', 'row-2', null, 'THIS_AND_NEXT');

    expect(written('financialTransaction')[0].data).toEqual({ routine_task_id: null });
    expect(updated('financialInstallmentPlan')).not.toHaveBeenCalled();
  });
});

describe('countRows (spec 187)', () => {
  it('SHOULD group the rows by task in ONE statement', async () => {
    db.financialTransaction.groupBy.mockResolvedValue([
      { _count: { _all: 2 }, routine_task_id: 'task-1' },
      { _count: { _all: 1 }, routine_task_id: null },
    ]);

    await expect(setup.countRows('routine-1')).resolves.toEqual([
      { count: 2, task_id: 'task-1' },
      { count: 1, task_id: null },
    ]);
    expect(db.financialTransaction.groupBy).toHaveBeenCalledTimes(1);
    expect(db.financialTransaction.groupBy).toHaveBeenCalledWith({
      _count: { _all: true },
      by: ['routine_task_id'],
      where: { routine_id: 'routine-1' },
    });
  });
});

describe('unlinkUserFromFamilyRoutines (spec 187 section 4)', () => {
  const routines = client.routine as { findMany: jest.Mock };

  it('SHOULD null both columns of the leaver personal rows in the family routines, in ONE transaction', async () => {
    routines.findMany.mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);
    db.financialTransaction.updateMany.mockResolvedValue({ count: 5 });

    await expect(setup.unlinkUserFromFamilyRoutines('u1', 'f1')).resolves.toBe(5);

    expect(routines.findMany).toHaveBeenCalledWith({
      select: { id: true },
      where: { owner: 'FAMILY', owner_id: 'f1' },
    });
    expect(db.$transaction).toHaveBeenCalledTimes(1);

    for (const model of models) {
      expect(written(model)).toEqual([
        {
          data: { routine_id: null, routine_task_id: null },
          where: {
            owner: 'USER',
            owner_id: 'u1',
            routine_id: { in: ['r1', 'r2'] },
            // Spec 188: a series a routine task drives never loses its routine (the CHECK needs the task).
            ...(model === 'financialRecurrence' ? { routine_managed: false } : {}),
          },
        },
      ]);
    }
  });

  it('SHOULD write nothing WHEN the family has no routine', async () => {
    routines.findMany.mockResolvedValue([]);

    await expect(setup.unlinkUserFromFamilyRoutines('u1', 'f1')).resolves.toBe(0);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('a series a routine task drives (spec 188)', () => {
  it('SHOULD flag a managed series in findGroups', async () => {
    db.financialRecurrence.findMany.mockResolvedValue([
      {
        id: 'series',
        owner: 'USER',
        owner_id: 'u1',
        routine: { name: 'Pest' },
        routine_id: 'r1',
        routine_managed: true,
        to_account_id: null,
      },
    ]);

    const [group] = await setup.findGroups([{ group_id: 'series', group_type: 'RECURRENCE' }]);

    expect(group).toMatchObject({ group_id: 'series', managed: true });
    expect(db.financialRecurrence.findMany.mock.calls[0][0].select).toMatchObject({
      routine_managed: true,
    });
  });

  it('SHOULD refuse to unlink or re-task a row of a managed series (ROUTINE_LINK_NOT_ALLOWED, MANAGED_BY_ROUTINE)', async () => {
    db.financialTransaction.findFirst.mockResolvedValue(
      linkedRow({ occurrence_number: 2, recurrence_id: 'series-1' }),
    );
    db.financialRecurrence.findFirst.mockResolvedValue({ id: 'series-1' });

    await expect(setup.unlinkRow('r1', 'row-2', 'ONLY_THIS')).rejects.toMatchObject({
      response: {
        code: 'ROUTINE_LINK_NOT_ALLOWED',
        items: [{ groupId: 'series-1', reason: 'MANAGED_BY_ROUTINE' }],
      },
      status: 422,
    });
    await expect(setup.updateRowTask('r1', 'row-2', null, 'ALL')).rejects.toMatchObject({
      status: 422,
    });
    expect(updated('financialTransaction')).not.toHaveBeenCalled();
    expect(updated('financialRecurrence')).not.toHaveBeenCalled();
  });
});
