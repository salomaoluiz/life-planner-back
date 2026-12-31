import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import { RoutineExpenseItem, RoutineLinkCandidate } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  lastDayOf,
  rateKey,
  stockRateDate,
  toCandidate,
  toCategoryLookups,
  toExpenseItem,
  toSummary,
  windowStart,
} from './routine-expense-output';

function category(overrides: Partial<CategoryEntity>): CategoryEntity {
  return {
    icon: 'tag',
    iconColor: '#112233',
    id: 'cat-1',
    name: 'Vet',
    parentId: null,
    ...overrides,
  } as CategoryEntity;
}

describe('dates and keys', () => {
  it('SHOULD find the last day, the rate key and the stock rate date', () => {
    expect(lastDayOf('2026-02')).toBe('2026-02-28');
    expect(rateKey('USD', '2026-12-05')).toBe('USD|2026-12-05');
    expect(stockRateDate('2026-11', '2026-12-10')).toBe('2026-11-30');
    expect(stockRateDate('2026-12', '2026-12-10')).toBe('2026-12-10');
  });

  it('SHOULD start the window 11 months back or at the older selected month', () => {
    expect(windowStart('2026-12', '2026-12')).toBe('2026-01');
    expect(windowStart('2025-03', '2026-12')).toBe('2025-03');
  });
});

describe('toCategoryLookups', () => {
  it('SHOULD walk the parents root to leaf and stop at a parent that cannot be read', () => {
    const parent = category({ id: 'cat-0', name: 'Pet health' });
    const leaf = category({ id: 'cat-1', parentId: 'cat-0' });
    const orphan = category({ id: 'cat-2', name: 'Food', parentId: 'cat-missing' });
    const lookups = toCategoryLookups(
      ['cat-1', 'cat-1', null, undefined, 'cat-2', 'cat-x'],
      [parent, leaf, orphan],
    );

    expect(lookups.map((entry) => entry.path)).toEqual([['Pet health', 'Vet'], ['Food']]);
  });
});

describe('toCandidate', () => {
  const base = {
    currency: 'BRL',
    date: '2026-12-05',
    description: 'Vet',
    groupId: 'group-1',
    groupType: 'TRANSACTION',
    kind: 'TRANSACTION',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    value: 1000,
  } as unknown as RoutineLinkCandidate;

  it('SHOULD give only the required fields of a plain candidate in a personal routine', () => {
    expect(toCandidate(base, new Map(), false)).toEqual({
      currency: 'BRL',
      date: '2026-12-05',
      description: 'Vet',
      groupId: 'group-1',
      groupType: 'TRANSACTION',
      kind: 'TRANSACTION',
      value: 1000,
    });
  });

  it('SHOULD add every optional field and the payer name in a family routine', () => {
    const full = {
      ...base,
      categoryId: 'cat-1',
      currentRoutine: { id: 'routine-1', name: 'Pets' },
      frequency: 'MONTHLY',
      installmentCount: 3,
      projected: true,
      sourceName: 'Card',
    } as unknown as RoutineLinkCandidate;
    const out = toCandidate(full, new Map([['user-1', 'Ana']]), true);

    expect(out).toMatchObject({
      categoryId: 'cat-1',
      currentRoutine: { id: 'routine-1', name: 'Pets' },
      frequency: 'MONTHLY',
      installmentCount: 3,
      payer: { id: 'user-1', name: 'Ana' },
      projected: true,
      sourceName: 'Card',
    });
  });
});

describe('toExpenseItem', () => {
  const base = {
    canOpen: true,
    canRemove: false,
    currency: 'BRL',
    date: '2026-12-05',
    description: 'Vet',
    groupId: 'group-1',
    groupType: 'TRANSACTION',
    id: 'row-1',
    kind: 'TRANSACTION',
    value: 1000,
  } as unknown as RoutineExpenseItem;

  it('SHOULD keep a BRL row as is, without optional fields', () => {
    expect(toExpenseItem(base, new Map(), new Map(), false)).toMatchObject({
      id: 'row-1',
      value: 1000,
      valueBrl: 1000,
    });
  });

  it('SHOULD convert a foreign row by its rate and leave it unconverted without one', () => {
    const foreign = { ...base, currency: 'USD' } as RoutineExpenseItem;

    expect(
      toExpenseItem(foreign, new Map(), new Map([[rateKey('USD', '2026-12-05'), 5]]), false),
    ).toMatchObject({ approx: true, valueBrl: 5000 });
    expect(toExpenseItem(foreign, new Map(), new Map(), false)).not.toHaveProperty('valueBrl');
  });

  it('SHOULD add the flags, the payer and the personal mark in a family routine', () => {
    const full = {
      ...base,
      categoryId: 'cat-1',
      installment: { count: 3, number: 1 },
      occurrence: { number: 2 },
      paid: true,
      payerId: 'user-1',
      personal: true,
      planned: true,
      sourceName: 'Card',
      taskId: 'task-1',
    } as unknown as RoutineExpenseItem;

    expect(toExpenseItem(full, new Map([['user-1', 'Ana']]), new Map(), true)).toMatchObject({
      categoryId: 'cat-1',
      paid: true,
      payer: { id: 'user-1', name: 'Ana' },
      personal: true,
      planned: true,
      sourceName: 'Card',
      taskId: 'task-1',
    });
  });
});

describe('toSummary', () => {
  const last12 = { approx: false, average: 0, byMonth: [], byTask: [], missingRate: 0, total: 0 };
  const month = { approx: false, count: 0, missingRate: 0, month: '2026-12', total: 0 };
  const stock = { approx: false, last12: 0, missingRate: 0, month: 0, noValueCount: 0 };

  it('SHOULD leave out the optional markers when they are off', () => {
    const out = toSummary({ last12, month }, stock);

    expect(out.last12).not.toHaveProperty('approx');
    expect(out.last12).not.toHaveProperty('missingRate');
    expect(out.month).not.toHaveProperty('planned');
    expect(out.stock).not.toHaveProperty('missingRate');
  });

  it('SHOULD carry them when they are on', () => {
    const out = toSummary(
      {
        last12: { ...last12, approx: true, missingRate: 2 },
        month: { ...month, approx: true, planned: 100, plannedCount: 1 },
      },
      { ...stock, missingRate: 1 },
    );

    expect(out.last12).toMatchObject({ approx: true, missingRate: 2 });
    expect(out.month).toMatchObject({ approx: true, planned: 100, plannedCount: 1 });
    expect(out.stock).toMatchObject({ missingRate: 1 });
  });
});
