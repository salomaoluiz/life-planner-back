import { RoutineGroupType, RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FinanceRoutineRepository } from './index';

const link = {
  countRows: jest.fn(),
  findGroups: jest.fn(),
  findRowById: jest.fn(),
  linkGroups: jest.fn(),
  unlinkRow: jest.fn(),
  unlinkUserFromFamilyRoutines: jest.fn(),
  updateRowTask: jest.fn(),
};
const expense = {
  findCandidates: jest.fn(),
  findRowsPage: jest.fn(),
  findSuggestions: jest.fn(),
  findTotals: jest.fn(),
};
const record = {
  category_id: 'cat-1',
  currency: 'BRL',
  current_routine_id: 'r9',
  current_routine_name: 'Pet',
  d: new Date('2026-12-03T00:00:00Z'),
  description: 'Vet',
  frequency_interval: 1,
  frequency_unit: 'MONTH',
  group_id: 'g1',
  group_type: 'RECURRENCE',
  installment_count: null,
  kind: 'INCOME',
  owner: 'FAMILY' as const,
  owner_id: 'fam-1',
  projected: true,
  source_name: 'Nubank',
  value: 100,
};
let setup: FinanceRoutineRepository;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new FinanceRoutineRepository(link as never, expense as never);
});

describe('FinanceRoutineRepository', () => {
  it('SHOULD map a candidate with its optional parts', async () => {
    expense.findCandidates.mockResolvedValue([
      record,
      {
        ...record,
        category_id: null,
        current_routine_name: null,
        frequency_unit: null,
        kind: 'EXPENSE',
        projected: false,
        source_name: null,
      },
    ]);

    const [full, bare] = await setup.findCandidates({} as never);

    expect(full).toEqual({
      categoryId: 'cat-1',
      currency: 'BRL',
      currentRoutine: { id: 'r9', name: 'Pet' },
      date: '2026-12-03',
      description: 'Vet',
      frequency: { interval: 1, unit: 'MONTH' },
      groupId: 'g1',
      groupType: RoutineGroupType.RECURRENCE,
      kind: 'INCOME',
      owner: OwnerType.FAMILY,
      ownerId: 'fam-1',
      projected: true,
      sourceName: 'Nubank',
      value: 100,
    });
    expect(bare).not.toHaveProperty('currentRoutine');
    expect(bare).not.toHaveProperty('categoryId');
    expect(bare).not.toHaveProperty('frequency');
    expect(bare).not.toHaveProperty('projected');
  });

  it('SHOULD map suggestions like candidates', async () => {
    expense.findSuggestions.mockResolvedValue([record]);

    await expect(setup.findSuggestions({} as never)).resolves.toHaveLength(1);
  });

  it('SHOULD map the groups AND translate refs both ways', async () => {
    link.findGroups.mockResolvedValue([
      {
        external_lock: false,
        group_id: 'g1',
        group_type: 'SPLIT',
        owner: 'USER',
        owner_id: 'u1',
        routine_id: 'r1',
        routine_name: 'Pet',
        stock_purchase: true,
        system_row: false,
        transfer: false,
      },
    ]);

    await expect(
      setup.findGroups([{ groupId: 'g1', groupType: RoutineGroupType.SPLIT }]),
    ).resolves.toEqual([
      {
        externallyLocked: false,
        groupId: 'g1',
        groupType: RoutineGroupType.SPLIT,
        owner: OwnerType.USER,
        ownerId: 'u1',
        routineId: 'r1',
        routineName: 'Pet',
        stockPurchase: true,
        systemRow: false,
        transfer: false,
      },
    ]);
    expect(link.findGroups).toHaveBeenCalledWith([{ group_id: 'g1', group_type: 'SPLIT' }]);
  });

  it('SHOULD map a row or null', async () => {
    link.findRowById.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'row-1',
      installment_number: 2,
      installment_plan_id: 'p',
      occurrence_number: null,
      owner: 'FAMILY',
      owner_id: 'fam-1',
      recurrence_id: null,
      routine_id: 'r1',
      routine_task_id: 't1',
      split_id: null,
    });

    await expect(setup.findRowById('r1', 'row-1')).resolves.toBeNull();
    await expect(setup.findRowById('r1', 'row-1')).resolves.toMatchObject({
      installmentNumber: 2,
      installmentPlanId: 'p',
      owner: OwnerType.FAMILY,
      routineTaskId: 't1',
    });
  });

  it('SHOULD delegate the writes', async () => {
    link.linkGroups.mockResolvedValue({ linked: 2, moved: 1 });
    link.updateRowTask.mockResolvedValue(3);

    await expect(
      setup.linkGroups('r1', 't1', [{ groupId: 'g1', groupType: RoutineGroupType.SINGLE }]),
    ).resolves.toEqual({ linked: 2, moved: 1 });
    expect(link.linkGroups).toHaveBeenCalledWith('r1', 't1', [
      { group_id: 'g1', group_type: 'SINGLE' },
    ]);
    await setup.unlinkRow('r1', 'row', RoutineUnlinkScope.ALL);
    expect(link.unlinkRow).toHaveBeenCalledWith('r1', 'row', 'ALL');
    await expect(
      setup.updateRowTask('r1', 'row', null, RoutineUnlinkScope.ONLY_THIS),
    ).resolves.toBe(3);
    expect(link.updateRowTask).toHaveBeenCalledWith('r1', 'row', null, 'ONLY_THIS');
  });
});

describe('FinanceRoutineRepository spec 187 reads', () => {
  const pageRecord = {
    category_id: 'cat-1',
    currency: 'BRL',
    d: new Date('2026-12-03T00:00:00Z'),
    description: 'Vet',
    id: 'row-1',
    installment_count: null,
    installment_number: null,
    installment_plan_id: null,
    is_card_row: false,
    kind: 'EXPENSE',
    occurrence_number: null,
    owner: 'FAMILY' as const,
    owner_id: 'fam-1',
    paid: null,
    projected: false,
    recurrence_id: null,
    routine_task_id: null,
    source_name: null,
    split_id: null,
    value: 1000,
  };

  it.each([
    [
      'split first',
      { installment_plan_id: 'p1', recurrence_id: 'r1', split_id: 's1' },
      'SPLIT',
      's1',
    ],
    ['plan second', { installment_plan_id: 'p1', recurrence_id: 'r1' }, 'INSTALLMENT_PLAN', 'p1'],
    ['series third', { recurrence_id: 'r1' }, 'RECURRENCE', 'r1'],
    ['single otherwise', {}, 'SINGLE', 'row-1'],
  ])('SHOULD give the group type priority: %s', async (_name, extra, groupType, groupId) => {
    expense.findRowsPage.mockResolvedValue([{ ...pageRecord, ...extra }]);

    const [row] = await setup.findRowsPage({ limit: 30, month: '2026-12', routineId: 'r' });

    expect(row).toMatchObject({ date: '2026-12-03', groupId, groupType, paid: false });
  });

  it('SHOULD map the installment, the occurrence and the source', async () => {
    expense.findRowsPage.mockResolvedValue([
      {
        ...pageRecord,
        installment_count: 3,
        installment_number: 2,
        installment_plan_id: 'p1',
        occurrence_number: 5,
        paid: true,
        recurrence_id: 'r1',
        source_name: 'Visa',
      },
    ]);

    const [row] = await setup.findRowsPage({ limit: 30, month: '2026-12', routineId: 'r' });

    expect(row).toMatchObject({
      installment: { count: 3, number: 2 },
      occurrence: { number: 5 },
      paid: true,
      sourceName: 'Visa',
    });
  });

  it('SHOULD split the total records into buckets and foreign rows with numbers', async () => {
    expense.findTotals.mockResolvedValue([
      {
        cnt: BigInt(2),
        currency: null,
        d: null,
        happened: true,
        month: '2026-12',
        row_kind: 'B',
        signed: BigInt(900),
        task_id: 't1',
      },
      {
        cnt: BigInt(1),
        currency: 'USD',
        d: new Date('2026-12-04T00:00:00Z'),
        happened: false,
        month: '2026-12',
        row_kind: 'F',
        signed: BigInt(-500),
        task_id: null,
      },
    ]);

    await expect(
      setup.findTotals({
        from: '2026-01-01',
        routineId: 'r',
        to: '2026-12-31',
        today: '2026-12-25',
      }),
    ).resolves.toEqual({
      buckets: [{ count: 2, happened: true, month: '2026-12', signed: 900, taskId: 't1' }],
      foreign: [
        {
          currency: 'USD',
          date: '2026-12-04',
          happened: false,
          month: '2026-12',
          planned: true,
          signed: -500,
          taskId: null,
        },
      ],
    });
  });

  it('SHOULD count rows per task, leaving the routine-only ones out of the map', async () => {
    link.countRows.mockResolvedValue([
      { count: 2, task_id: 't1' },
      { count: 1, task_id: null },
    ]);

    const result = await setup.countRows('r');

    expect(result.total).toBe(3);
    expect([...result.byTask]).toEqual([['t1', 2]]);
  });

  it('SHOULD pass the member removal to the datasource', async () => {
    link.unlinkUserFromFamilyRoutines.mockResolvedValue(2);

    await expect(setup.unlinkUserFromFamilyRoutines('u', 'f')).resolves.toBe(2);
    expect(link.unlinkUserFromFamilyRoutines).toHaveBeenCalledWith('u', 'f');
  });
});
