import { ChecklistState } from '@travel/domain/enum';

import { summarize } from './index';

function item(id: string, state: ChecklistState, dueDate: null | string) {
  return { dueDate, id, state, title: id };
}

describe('summarize', () => {
  it('SHOULD count states, find the next deadline and cut the preview to 5 pending', () => {
    const result = summarize([
      item('1', ChecklistState.LATE, '2026-11-12'),
      item('2', ChecklistState.DUE_SOON, '2026-12-12'),
      item('3', ChecklistState.ON_TIME, '2027-01-11'),
      item('4', ChecklistState.NO_DEADLINE, null),
      item('5', ChecklistState.DONE, '2026-10-01'),
      item('6', ChecklistState.ON_TIME, '2027-01-12'),
      item('7', ChecklistState.ON_TIME, '2027-01-13'),
      item('8', ChecklistState.ON_TIME, '2027-01-14'),
    ]);

    expect(result.counts).toEqual({ done: 1, dueSoon: 1, late: 1, noDeadline: 1, total: 8 });
    expect(result.nextDue).toBe('2026-11-12');
    expect(result.preview.map((entry) => entry.id)).toEqual(['1', '2', '3', '6', '7']);
  });
  it('SHOULD return no next deadline when every pending item has none', () => {
    expect(summarize([item('1', ChecklistState.NO_DEADLINE, null)]).nextDue).toBeNull();
  });
});
