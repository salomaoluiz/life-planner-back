import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';

import { CommentOccurrence } from './index';

const base = { hasComments: false, hasMark: false, today: '2026-12-23' };
// The fixture task is due on Monday, Wednesday and Friday from 2026-12-21.

describe('CommentOccurrence', () => {
  it('SHOULD accept a due date AND refuse a date that is not due, unmarked and uncommented', () => {
    const task = taskFixture();

    expect(CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-23', task })).toBe(true);
    expect(CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-22', task })).toBe(false);
  });

  it('SHOULD accept a marked date AND a date that already has comments', () => {
    const task = taskFixture();

    expect(
      CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-22', hasMark: true, task }),
    ).toBe(true);
    expect(
      CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-22', hasComments: true, task }),
    ).toBe(true);
  });

  it('SHOULD stop at today plus 182 days', () => {
    const task = taskFixture({
      frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    });
    const limit = { ...base, today: '2026-12-23' };

    expect(CommentOccurrence.isCommentable({ ...limit, dueDate: '2027-06-23', task })).toBe(true);
    expect(CommentOccurrence.isCommentable({ ...limit, dueDate: '2027-06-24', task })).toBe(false);
  });

  it('SHOULD refuse dates before countFrom', () => {
    const task = taskFixture();

    expect(
      CommentOccurrence.isCommentable({
        ...base,
        countFrom: '2026-12-25',
        dueDate: '2026-12-23',
        task,
      }),
    ).toBe(false);
  });

  it('SHOULD accept only the open date of a FROM_LAST_DONE task', () => {
    const task = taskFixture();

    expect(
      CommentOccurrence.isCommentable({
        ...base,
        dueDate: '2026-12-22',
        floatingOpenDate: '2026-12-22',
        task,
      }),
    ).toBe(true);
    expect(
      CommentOccurrence.isCommentable({
        ...base,
        dueDate: '2026-12-23',
        floatingOpenDate: '2026-12-22',
        task,
      }),
    ).toBe(false);
  });

  it('SHOULD take only today for TIMES_PER_WEEK, AND the start date for ONCE', () => {
    const weekly = taskFixture({
      frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
    });
    const once = taskFixture({
      frequency: { kind: RoutineFrequencyKind.ONCE },
      startDate: '2026-12-25',
    });

    expect(CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-23', task: weekly })).toBe(
      true,
    );
    expect(CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-24', task: weekly })).toBe(
      false,
    );
    expect(CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-25', task: once })).toBe(
      true,
    );
    expect(CommentOccurrence.isCommentable({ ...base, dueDate: '2026-12-26', task: once })).toBe(
      false,
    );
  });
});
