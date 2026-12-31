import { RoutineMarkStatus } from '@routine/domain/enum';

import { doers } from './index';

function mark(
  dueDate: string,
  doneById: null | string,
  turnUserId: null | string = null,
  status = RoutineMarkStatus.DONE,
) {
  return { doneById, dueDate, status, turnUserId };
}
const period = { from: '2026-11-25', to: '2026-12-24' };
const window = { countFrom: '2026-11-01' };

describe('TaskDoers', () => {
  it('SHOULD count the done marks per person, most first', () => {
    const result = doers({
      marks: [mark('2026-12-21', 'u2'), mark('2026-12-22', 'u1'), mark('2026-12-23', 'u1')],
      period,
      window,
    });

    expect(result.doers).toEqual([
      { count: 2, userId: 'u1' },
      { count: 1, userId: 'u2' },
    ]);
  });

  it('SHOULD group a mark without a person together', () => {
    const result = doers({
      marks: [mark('2026-12-21', null), mark('2026-12-22', null), mark('2026-12-23', 'u1')],
      period,
      window,
    });

    expect(result.doers).toEqual([
      { count: 2, userId: null },
      { count: 1, userId: 'u1' },
    ]);
  });

  it('SHOULD count a covered turn only when the stored turn is someone else', () => {
    const result = doers({
      marks: [
        mark('2026-12-21', 'u1', 'u2'),
        mark('2026-12-22', 'u1', 'u1'),
        mark('2026-12-23', 'u1', null),
      ],
      period,
      window,
    });

    expect(result.coveredCount).toBe(1);
  });

  it('SHOULD ignore skipped marks, dates outside the period AND before the count-from day', () => {
    const result = doers({
      marks: [
        mark('2026-12-21', 'u1', null, RoutineMarkStatus.SKIPPED),
        mark('2026-11-20', 'u1'),
        mark('2026-12-28', 'u1'),
      ],
      period,
      window: { countFrom: '2026-12-01' },
    });

    expect(result).toEqual({ coveredCount: 0, doers: [] });
  });

  it('SHOULD order people with the same count by id, a person without an id last', () => {
    const result = doers({
      marks: [
        mark('2026-12-21', 'u2'),
        mark('2026-12-22', 'u1'),
        mark('2026-12-23', null),
        mark('2026-12-24', 'u3'),
      ],
      period,
      window,
    });

    expect(result.doers.map((entry) => entry.userId)).toEqual(['u1', 'u2', 'u3', null]);
  });
});
