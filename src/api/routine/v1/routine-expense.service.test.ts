import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { RoutineExpenseService } from '@api/routine/v1/routine-expense.service';
import { RoutineExpenseItem, RoutineGroupType } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const routineId = 'routine-1';
const family = { id: 'fam-1', type: OwnerType.FAMILY };
const spies = {
  access: jest.fn(),
  assert: jest.fn(),
  candidates: jest.fn(),
  categories: jest.fn(),
  clock: jest.fn(),
  link: jest.fn(),
  rates: jest.fn(),
  rows: jest.fn(),
  runInTransaction: jest.fn(),
  stock: jest.fn(),
  totals: jest.fn(),
  unlink: jest.fn(),
  update: jest.fn(),
  users: jest.fn(),
};
const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: family.id },
];

function build(): RoutineExpenseService {
  const service = new RoutineExpenseService(
    { access: spies.access, clock: spies.clock } as never,
    { runInTransaction: spies.runInTransaction } as never,
    { execute: spies.assert } as never,
    { execute: spies.rows } as never,
    { execute: spies.totals } as never,
    { execute: spies.candidates } as never,
    { execute: spies.link } as never,
    { execute: spies.unlink } as never,
    { execute: spies.update } as never,
    { execute: spies.stock } as never,
    { execute: spies.rates } as never,
    { execute: spies.users } as never,
    { execute: spies.categories } as never,
  );

  return service;
}
function item(overrides: Partial<RoutineExpenseItem> = {}): RoutineExpenseItem {
  return {
    canOpen: true,
    canRemove: true,
    categoryId: null,
    currency: 'BRL',
    date: '2026-12-03',
    description: 'Vet clinic',
    groupId: 'row-1',
    groupType: RoutineGroupType.SINGLE,
    id: 'row-1',
    isCardRow: false,
    kind: 'EXPENSE',
    owner: OwnerType.FAMILY,
    ownerId: family.id,
    paid: true,
    personal: false,
    planned: false,
    projected: false,
    sourceName: 'Bank account',
    taskId: 'task-1',
    value: 28000,
    ...overrides,
  };
}
function linkable(ownerType: OwnerType = OwnerType.FAMILY, taskId: null | string = null) {
  return {
    routine: {
      archived: false,
      id: routineId,
      name: 'Pet care',
      ownerId: ownerType === OwnerType.FAMILY ? family.id : 'user-1',
      ownerType,
    },
    taskId,
    tasks: [
      { archived: false, id: 'task-1', name: 'Yearly vaccine' },
      { archived: true, id: 'task-2', name: 'Old task' },
    ],
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  spies.access.mockResolvedValue({ accessibleOwners: owners, familyNames: new Map() });
  spies.clock.mockResolvedValue({
    minutes: 600,
    timeZone: 'America/Sao_Paulo',
    today: '2026-12-28',
  });
  spies.assert.mockResolvedValue(linkable());
  spies.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());
  spies.rows.mockResolvedValue({ items: [], nextCursor: null });
  spies.totals.mockResolvedValue({ buckets: [], foreign: [] });
  spies.stock.mockResolvedValue({ groups: [] });
  spies.rates.mockResolvedValue([]);
  spies.users.mockResolvedValue([]);
  spies.categories.mockResolvedValue([]);
});

describe('RoutineExpenseService.expenses', () => {
  const foreign = item({
    canOpen: false,
    canRemove: false,
    currency: 'USD',
    date: '2026-12-20',
    description: 'Medicine',
    groupId: 'row-3',
    id: 'row-3',
    owner: OwnerType.USER,
    ownerId: 'user-2',
    payerId: 'user-2',
    personal: true,
    sourceName: undefined,
    taskId: null,
    value: 1200,
  });

  it('SHOULD answer the first page with the summary, ONE rates call for rows, totals AND stock, AND the contract example', async () => {
    spies.rows.mockResolvedValue({ items: [item(), foreign], nextCursor: null });
    spies.totals.mockResolvedValue({
      buckets: [{ count: 2, happened: true, month: '2026-12', signed: 53820, taskId: 'task-1' }],
      foreign: [
        {
          currency: 'USD',
          date: '2026-12-20',
          happened: true,
          month: '2026-12',
          planned: false,
          signed: 1200,
          taskId: null,
        },
      ],
    });
    spies.stock.mockResolvedValue({
      groups: [
        { currency: 'BRL', month: '2026-12', noValueCount: 1, valueCents: 6240 },
        { currency: 'USD', month: '2026-11', noValueCount: 0, valueCents: 1000 },
      ],
    });
    spies.rates.mockResolvedValue([
      { currency: 'USD', date: '2026-12-20', rate: '5.51' },
      { currency: 'USD', date: '2026-11-30', rate: '5' },
    ]);
    spies.users.mockResolvedValue([
      { email: 'member@example.com', id: 'user-2', name: 'Test Member', photoUrl: null },
    ]);

    const result = await build().expenses('user-1', routineId, {});

    expect(spies.rates).toHaveBeenCalledTimes(1);
    expect(spies.rates.mock.calls[0][0].needs).toEqual(
      expect.arrayContaining([
        { currency: 'USD', date: '2026-12-20' },
        { currency: 'USD', date: '2026-11-30' },
      ]),
    );
    expect(spies.rates.mock.calls[0][0].needs).toHaveLength(2);
    expect(result.items[1]).toEqual({
      approx: true,
      canOpen: false,
      canRemove: false,
      currency: 'USD',
      date: '2026-12-20',
      description: 'Medicine',
      groupId: 'row-3',
      groupType: 'SINGLE',
      id: 'row-3',
      kind: 'EXPENSE',
      paid: true,
      payer: { id: 'user-2', name: 'Test Member' },
      personal: true,
      value: 1200,
      valueBrl: 6612,
    });
    expect(result.items[0]).toMatchObject({
      canOpen: true,
      canRemove: true,
      sourceName: 'Bank account',
      taskId: 'task-1',
      valueBrl: 28000,
    });
    expect(result.summary?.month).toEqual({
      approx: true,
      count: 3,
      missingRate: 0,
      month: '2026-12',
      planned: 0,
      plannedCount: 0,
      total: 60432,
    });
    expect(result.summary?.stock).toEqual({
      approx: true,
      last12: 6240 + 5000,
      month: 6240,
      noValueCount: 1,
    });
    expect(result.lookups.tasks).toEqual([
      { id: 'task-1', name: 'Yearly vaccine' },
      { id: 'task-2', name: 'Old task' },
    ]);
    expect(JSON.stringify(result)).not.toMatch(/email|createdBy|owner_id|ownerId/);
    expect(spies.users).toHaveBeenCalledTimes(1);
    expect(spies.users).toHaveBeenCalledWith({ ids: ['user-2'] });
  });

  it('SHOULD read the totals AND the stock only on the first page AND never a summary with a cursor', async () => {
    spies.rows.mockResolvedValue({ items: [foreign], nextCursor: null });
    spies.rates.mockResolvedValue([{ currency: 'USD', date: '2026-12-20', rate: '5.51' }]);

    const result = await build().expenses('user-1', routineId, { cursor: '2026-12-03|row-1' });

    expect(result.summary).toBeUndefined();
    expect(spies.totals).not.toHaveBeenCalled();
    expect(spies.stock).not.toHaveBeenCalled();
    expect(spies.rates).toHaveBeenCalledTimes(1);
    expect(spies.rates.mock.calls[0][0].needs).toEqual([{ currency: 'USD', date: '2026-12-20' }]);
  });

  it('SHOULD make no rates call AND no users call when nothing is foreign AND nobody paid personally', async () => {
    spies.rows.mockResolvedValue({ items: [item()], nextCursor: '2026-12-03|row-1' });

    const result = await build().expenses('user-1', routineId, {});

    expect(spies.rates).not.toHaveBeenCalled();
    expect(spies.users).not.toHaveBeenCalled();
    expect(spies.categories).not.toHaveBeenCalled();
    expect(result.nextCursor).toBe('2026-12-03|row-1');
    expect(result.summary?.last12.byMonth).toHaveLength(12);
  });

  it('SHOULD leave a foreign row without a stored rate with no BRL value AND no approx flag', async () => {
    spies.rows.mockResolvedValue({ items: [foreign], nextCursor: null });

    const result = await build().expenses('user-1', routineId, { cursor: 'x|y' });

    expect(result.items[0].valueBrl).toBeUndefined();
    expect(result.items[0].approx).toBeUndefined();
  });

  it('SHOULD name the personal payers only for a family routine AND never call the users for a personal one', async () => {
    spies.assert.mockResolvedValue(linkable(OwnerType.USER));
    spies.rows.mockResolvedValue({
      items: [
        item({ owner: OwnerType.USER, ownerId: 'user-1', payerId: 'user-1', personal: true }),
      ],
      nextCursor: null,
    });

    const result = await build().expenses('user-1', routineId, { cursor: 'x|y' });

    expect(spies.users).not.toHaveBeenCalled();
    expect(result.items[0].payer).toBeUndefined();
    expect(result.items[0].personal).toBeUndefined();
  });

  it('SHOULD build the category lookups with the tree path AND without the archived flag, in ONE read', async () => {
    spies.rows.mockResolvedValue({
      items: [item({ categoryId: 'cat-2' }), item({ categoryId: 'cat-2', id: 'row-2' })],
      nextCursor: null,
    });
    spies.categories.mockResolvedValue([
      { icon: 'paw', iconColor: '#111111', id: 'cat-1', name: 'Pet health' },
      { icon: 'needle', iconColor: '#222222', id: 'cat-2', name: 'Vet', parentId: 'cat-1' },
    ]);

    const result = await build().expenses('user-1', routineId, { cursor: 'x|y' });

    expect(spies.categories).toHaveBeenCalledTimes(1);
    expect(spies.categories).toHaveBeenCalledWith({
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: 'user-1' },
        { owner: OwnerType.FAMILY, ownerId: family.id },
      ],
    });
    expect(result.lookups.categories).toEqual([
      { color: '#222222', icon: 'needle', id: 'cat-2', name: 'Vet', path: ['Pet health', 'Vet'] },
    ]);
  });

  it('SHOULD answer 400 for a month after the current one AND for one more than 24 months back, 200 on the edges', async () => {
    const service = build();

    await expect(service.expenses('user-1', routineId, { month: '2027-01' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.expenses('user-1', routineId, { month: '2024-11' })).rejects.toThrow(
      BadRequestException,
    );
    expect(spies.assert).not.toHaveBeenCalled();
    await expect(
      service.expenses('user-1', routineId, { month: '2024-12' }),
    ).resolves.toBeDefined();
    await expect(
      service.expenses('user-1', routineId, { month: '2026-12' }),
    ).resolves.toBeDefined();
  });

  it('SHOULD ask the stock for the window of the months AND the selected older month', async () => {
    await build().expenses('user-1', routineId, { month: '2025-03' });

    expect(spies.stock).toHaveBeenCalledWith({
      from: '2025-03-01',
      taskIds: ['task-1', 'task-2'],
      timeZone: 'America/Sao_Paulo',
      to: '2026-12-28',
    });
    expect(spies.totals).toHaveBeenCalledWith({
      currentMonth: '2026-12',
      month: '2025-03',
      routineId,
      today: '2026-12-28',
    });
  });

  it('SHOULD let the 404 of the routine through before any finance read', async () => {
    spies.assert.mockRejectedValue(new NotFoundException());

    await expect(build().expenses('user-1', routineId, {})).rejects.toThrow(NotFoundException);
    expect(spies.rows).not.toHaveBeenCalled();
  });
});

describe('RoutineExpenseService.candidates', () => {
  it('SHOULD map the candidates with the payer name, the current routine AND the categories lookup', async () => {
    const base = {
      categoryId: 'cat-1',
      currency: 'BRL',
      date: '2026-12-22',
      description: 'Dog food',
      groupId: 'g-1',
      groupType: RoutineGroupType.INSTALLMENT_PLAN,
      installmentCount: 3,
      kind: 'EXPENSE' as const,
      owner: OwnerType.USER,
      ownerId: 'user-1',
      sourceName: 'Visa',
      value: 7330,
    };

    spies.candidates.mockResolvedValue({
      items: [
        {
          ...base,
          currentRoutine: { id: 'routine-2', name: 'Walks' },
          groupId: 'g-2',
          owner: OwnerType.FAMILY,
          ownerId: family.id,
        },
      ],
      nextCursor: null,
      suggestions: [base],
    });
    spies.users.mockResolvedValue([{ email: 'a@example.com', id: 'user-1', name: 'Ana' }]);
    spies.categories.mockResolvedValue([
      { icon: 'paw', iconColor: '#111111', id: 'cat-1', name: 'Food' },
    ]);

    const result = await build().candidates('user-1', routineId, { q: 'dog' });

    expect(spies.candidates).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: owners,
        actorUserId: 'user-1',
        q: 'dog',
        routine: { archived: false, id: routineId, ownerId: family.id, ownerType: 'FAMILY' },
        today: '2026-12-28',
      }),
    );
    expect(result.suggestions?.[0]).toMatchObject({
      installmentCount: 3,
      payer: { id: 'user-1', name: 'Ana' },
    });
    expect(result.items[0]).toMatchObject({ currentRoutine: { id: 'routine-2', name: 'Walks' } });
    expect(result.items[0].payer).toBeUndefined();
    expect(result.lookups.categories).toEqual([
      { color: '#111111', icon: 'paw', id: 'cat-1', name: 'Food', path: ['Food'] },
    ]);
    expect(spies.users).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toContain('@');
  });

  it('SHOULD omit suggestions on a later page AND skip the lookups when there is nothing to name', async () => {
    spies.candidates.mockResolvedValue({ items: [], nextCursor: null });

    const result = await build().candidates('user-1', routineId, { cursor: 'a|b' });

    expect(result).toEqual({ items: [], lookups: { categories: [] }, nextCursor: null });
    expect(spies.users).not.toHaveBeenCalled();
    expect(spies.categories).not.toHaveBeenCalled();
  });
});

describe('RoutineExpenseService writes', () => {
  const items = [{ groupId: 'g-1', groupType: RoutineGroupType.SINGLE }];

  it('SHOULD link inside ONE transaction with the task checked AND hand the routine as the finance use case needs it', async () => {
    spies.assert.mockResolvedValue(linkable(OwnerType.FAMILY, 'task-1'));
    spies.link.mockResolvedValue({ linked: 14, moved: 1 });

    const result = await build().link('user-1', routineId, { items, taskId: 'task-1' });

    expect(result).toEqual({ linked: 14, moved: 1 });
    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    expect(spies.assert).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: routineId,
      taskId: 'task-1',
      write: true,
    });
    expect(spies.link).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      items,
      routine: { archived: false, id: routineId, ownerId: family.id, ownerType: 'FAMILY' },
      taskId: 'task-1',
    });
  });

  it('SHOULD refuse an archived routine AND a task of another routine before any finance call', async () => {
    spies.assert.mockRejectedValueOnce(
      new UnprocessableEntityException({ code: 'ROUTINE_ARCHIVED' }),
    );
    await expect(build().link('user-1', routineId, { items })).rejects.toThrow(
      UnprocessableEntityException,
    );
    spies.assert.mockRejectedValueOnce(
      new UnprocessableEntityException({ code: 'TASK_NOT_IN_ROUTINE' }),
    );
    await expect(
      build().changeTask('user-1', routineId, 'row-1', 'task-9', undefined),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(spies.link).not.toHaveBeenCalled();
    expect(spies.update).not.toHaveBeenCalled();
  });

  it('SHOULD change the task (null clears it) with the scope AND validate a task only when one is sent', async () => {
    spies.update.mockResolvedValue({ updated: 3 });

    expect(
      await build().changeTask('user-1', routineId, 'row-1', 'task-1', 'ALL' as never),
    ).toEqual({ updated: 3 });
    expect(spies.assert).toHaveBeenLastCalledWith({
      accessibleOwners: owners,
      id: routineId,
      taskId: 'task-1',
      write: true,
    });

    await build().changeTask('user-1', routineId, 'row-1', null, undefined);

    expect(spies.assert).toHaveBeenLastCalledWith({
      accessibleOwners: owners,
      id: routineId,
      taskId: undefined,
      write: true,
    });
    expect(spies.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ rowId: 'row-1', scope: undefined, taskId: null }),
    );
  });

  it('SHOULD unlink in a transaction with the writable routine AND the scope', async () => {
    await build().unlink('user-1', routineId, 'row-1', 'THIS_AND_NEXT' as never);

    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    expect(spies.assert).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: routineId,
      write: true,
    });
    expect(spies.unlink).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      routine: { archived: false, id: routineId, ownerId: family.id, ownerType: 'FAMILY' },
      rowId: 'row-1',
      scope: 'THIS_AND_NEXT',
    });
  });
});
