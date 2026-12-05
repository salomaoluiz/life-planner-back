import { TripBudgetState } from '@travel/domain/enum';

import { BudgetRowSum, computeBudgetProgress } from './index';

function row(categoryId: null | string, spent: number, extra: Partial<BudgetRowSum> = {}) {
  return { categoryId, estimated: 0, planned: 0, spent, system: false, ...extra };
}

const parents = new Map<string, null | string>([
  ['bus', 'transport'],
  ['flights', 'transport'],
  ['food', null],
  ['transport', null],
]);

describe('computeBudgetProgress', () => {
  it('SHOULD give a row to the most specific line and the rest of the subtree to the parent line', () => {
    const result = computeBudgetProgress({
      lines: [
        { amount: 100000, categoryId: 'transport', id: 'l1', position: 0 },
        { amount: 50000, categoryId: 'flights', id: 'l2', position: 1 },
      ],
      otherAmount: null,
      parents,
      rows: [row('flights', 30000), row('bus', 10000), row('transport', 5000)],
    });

    expect(result.lines[0]).toMatchObject({
      childHint: ['bus'],
      restOfSubtree: true,
      spent: 15000,
    });
    expect(result.lines[1]).toMatchObject({ restOfSubtree: false, spent: 30000 });
  });

  it('SHOULD count rows without category, system categories and unmatched categories in Others', () => {
    const result = computeBudgetProgress({
      lines: [{ amount: 10000, categoryId: 'transport', id: 'l1', position: 0 }],
      otherAmount: 5000,
      parents,
      rows: [row(null, 100), row('food', 200), row('transport', 300, { system: true })],
    });

    expect(result.other).toMatchObject({ amount: 5000, spent: 600, state: TripBudgetState.OK });
    expect(result.lines[0].spent).toBe(0);
  });

  it.each([
    [7900, TripBudgetState.OK],
    [8000, TripBudgetState.WARNING],
    [10000, TripBudgetState.WARNING],
    [10100, TripBudgetState.OVER],
  ])('SHOULD be %s of the line => %s', (spent, state) => {
    const result = computeBudgetProgress({
      lines: [{ amount: 10000, categoryId: 'food', id: 'l1', position: 0 }],
      otherAmount: null,
      parents,
      rows: [row('food', spent)],
    });

    expect(result.lines[0].state).toBe(state);
    expect(result.lines[0].usedBp).toBe(spent);
  });

  it('SHOULD add planned to the used share and keep the estimated figure', () => {
    const result = computeBudgetProgress({
      lines: [{ amount: 10000, categoryId: 'food', id: 'l1', position: 0 }],
      otherAmount: null,
      parents,
      rows: [row('food', 5000, { estimated: 2000, planned: 3500 })],
    });

    expect(result.lines[0]).toMatchObject({ estimated: 2000, state: TripBudgetState.WARNING });
    expect(result.total).toMatchObject({ amount: 10000, remaining: 1500, usedBp: 8500 });
  });

  it('SHOULD show a refund-only line as credit: negative spent, 0 used, OK', () => {
    const result = computeBudgetProgress({
      lines: [{ amount: 10000, categoryId: 'food', id: 'l1', position: 0 }],
      otherAmount: null,
      parents,
      rows: [row('food', -2000)],
    });

    expect(result.lines[0]).toMatchObject({ spent: -2000, state: TripBudgetState.OK, usedBp: 0 });
  });

  it('SHOULD give Others with no amount the state NONE and no percentage', () => {
    const result = computeBudgetProgress({
      lines: [{ amount: 10000, categoryId: 'food', id: 'l1', position: 0 }],
      otherAmount: null,
      parents,
      rows: [row('transport', 900)],
    });

    expect(result.other).toMatchObject({ spent: 900, state: TripBudgetState.NONE, usedBp: null });
  });

  it('SHOULD total the lines and Others and let the remaining go negative', () => {
    const result = computeBudgetProgress({
      lines: [{ amount: 10000, categoryId: 'food', id: 'l1', position: 0 }],
      otherAmount: 5000,
      parents,
      rows: [row('food', 12000), row('transport', 4000)],
    });

    expect(result.total).toMatchObject({
      amount: 15000,
      remaining: -1000,
      state: TripBudgetState.OVER,
    });
  });
});
