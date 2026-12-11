import { ChecklistState } from '@travel/domain/enum';

import { compareChecklistItems, computeDue } from './index';

const base = { daysBefore: 10, doneAt: null, startDate: '2027-02-10', today: '2026-12-08' };

describe('computeDue', () => {
  it('SHOULD return the spec dates and states', () => {
    expect(computeDue({ ...base, daysBefore: 90 })).toEqual({
      dueDate: '2026-11-12',
      state: ChecklistState.LATE,
    });
    expect(computeDue({ ...base, daysBefore: 60 })).toEqual({
      dueDate: '2026-12-12',
      state: ChecklistState.DUE_SOON,
    });
    expect(computeDue({ ...base, daysBefore: 30 })).toEqual({
      dueDate: '2027-01-11',
      state: ChecklistState.ON_TIME,
    });
  });
  it('SHOULD treat the deadline today and today+7 as due soon and today+8 as on time', () => {
    const today = '2027-01-01';

    expect(computeDue({ ...base, daysBefore: 40, today }).state).toBe(ChecklistState.DUE_SOON);
    expect(computeDue({ ...base, daysBefore: 33, today }).state).toBe(ChecklistState.DUE_SOON);
    expect(computeDue({ ...base, daysBefore: 32, today }).state).toBe(ChecklistState.ON_TIME);
    expect(computeDue({ ...base, daysBefore: 41, today }).state).toBe(ChecklistState.LATE);
  });
  it('SHOULD make daysBefore 0 due soon the week before and late the day after departure', () => {
    expect(computeDue({ ...base, daysBefore: 0, today: '2027-02-03' }).state).toBe(
      ChecklistState.DUE_SOON,
    );
    expect(computeDue({ ...base, daysBefore: 0, today: '2027-02-11' }).state).toBe(
      ChecklistState.LATE,
    );
  });
  it('SHOULD make every dated pending item late once the trip has started', () => {
    expect(computeDue({ ...base, daysBefore: 1, today: '2027-02-12' }).state).toBe(
      ChecklistState.LATE,
    );
  });
  it('SHOULD return NO_DEADLINE without a deadline and DONE whatever the deadline', () => {
    expect(computeDue({ ...base, daysBefore: null })).toEqual({
      dueDate: null,
      state: ChecklistState.NO_DEADLINE,
    });
    expect(computeDue({ ...base, daysBefore: 90, doneAt: new Date() }).state).toBe(
      ChecklistState.DONE,
    );
  });
});

describe('compareChecklistItems', () => {
  function item(id: string, state: ChecklistState, dueDate: null | string, extra = {}) {
    return {
      dueDate,
      id,
      state,
      title: id,
      ...extra,
    };
  }

  it('SHOULD order pending by deadline, no deadline last, then done by doneAt desc', () => {
    const items = [
      item('done-old', ChecklistState.DONE, null, { doneAt: new Date('2026-01-01') }),
      item('none', ChecklistState.NO_DEADLINE, null),
      item('soon', ChecklistState.DUE_SOON, '2026-12-12'),
      item('done-new', ChecklistState.DONE, null, { doneAt: new Date('2026-02-01') }),
      item('late', ChecklistState.LATE, '2026-11-12'),
      item('later', ChecklistState.ON_TIME, '2027-01-11'),
    ];

    expect(items.sort(compareChecklistItems).map((entry) => entry.id)).toEqual([
      'late',
      'soon',
      'later',
      'none',
      'done-new',
      'done-old',
    ]);
  });
  it('SHOULD break ties by title then id', () => {
    const a = item('b', ChecklistState.LATE, '2026-11-12', { title: 'Alpha' });
    const b = item('a', ChecklistState.LATE, '2026-11-12', { title: 'Alpha' });

    expect([a, b].sort(compareChecklistItems).map((entry) => entry.id)).toEqual(['a', 'b']);
  });
});
