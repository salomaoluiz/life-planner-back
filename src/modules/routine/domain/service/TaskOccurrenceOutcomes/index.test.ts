import {
  HistoryAction,
  HistoryOffScheduleReason,
  OccurrenceStateValue,
  RoutineFrequencyKind,
} from '@routine/domain/enum';

import { CLOCK, done, goal, skipped, trash, windowOf } from './fixtures';
import { countedOutcomes, dayActions, daysEarly, offScheduleMarks } from './index';

function run(
  marks = [done('2026-12-16'), done('2026-12-18'), done('2026-12-21'), done('2026-12-23')],
) {
  const task = trash();

  return countedOutcomes({ clock: CLOCK, marks, task, window: windowOf(task) });
}
function stateOf(outcomes: ReturnType<typeof run>, date: string) {
  return outcomes.find((outcome) => outcome.date === date)?.state;
}

describe('TaskOccurrenceOutcomes', () => {
  describe('countedOutcomes', () => {
    it('SHOULD mark the unmarked past due date MISSED by the 179 rule AND done ones DONE', () => {
      const outcomes = run();

      expect(stateOf(outcomes, '2026-12-14')).toBe(OccurrenceStateValue.MISSED);
      expect(stateOf(outcomes, '2026-12-16')).toBe(OccurrenceStateValue.DONE);
      expect(stateOf(outcomes, '2026-12-23')).toBe(OccurrenceStateValue.DONE);
    });

    it('SHOULD not list a due date after today unless it was done ahead', () => {
      const outcomes = run();

      expect(outcomes.some((outcome) => outcome.date > '2026-12-24')).toBe(false);
    });

    it('SHOULD flag a mark done before its due date as ahead', () => {
      const outcomes = run([done('2026-12-18', '2026-12-17')]);

      expect(outcomes.find((outcome) => outcome.date === '2026-12-18')).toMatchObject({
        ahead: true,
        closed: true,
      });
    });

    it('SHOULD include a future due date done ahead as a DONE outcome', () => {
      const outcomes = run([done('2026-12-28', '2026-12-24')]);

      expect(outcomes[outcomes.length - 1]).toEqual({
        ahead: true,
        closed: true,
        date: '2026-12-28',
        state: OccurrenceStateValue.DONE,
      });
    });

    it('SHOULD leave the open states out of the closed ones', () => {
      const outcomes = run();
      const open = outcomes.filter((outcome) => !outcome.closed);

      expect(open.every((outcome) => outcome.state !== OccurrenceStateValue.MISSED)).toBe(true);
    });

    it('SHOULD NOT count unmarked due dates before the count-from day (no miss before the change)', () => {
      const task = trash({ scheduleChangedOn: '2026-12-10' });
      const outcomes = countedOutcomes({
        clock: CLOCK,
        marks: [],
        task,
        window: windowOf(task),
      });

      expect(outcomes[0].date).toBe('2026-12-11');
      expect(outcomes.some((outcome) => outcome.date === '2026-12-07')).toBe(false);
    });

    it('SHOULD freeze an archived task at the archive date', () => {
      const task = trash();
      const window = windowOf(task, { archivedAt: new Date('2026-11-30T15:00:00.000Z') });
      const outcomes = countedOutcomes({ clock: CLOCK, marks: [], task, window });

      expect(outcomes[outcomes.length - 1].date).toBe('2026-11-30');
      expect(stateOf(outcomes, '2026-11-27')).toBe(OccurrenceStateValue.MISSED);
      expect(stateOf(outcomes, '2026-11-30')).toBe(OccurrenceStateValue.OVERDUE);
    });

    it('SHOULD return nothing for TIMES_PER_WEEK', () => {
      const task = goal(3);

      expect(
        countedOutcomes({
          clock: CLOCK,
          marks: [done('2026-12-21')],
          task,
          window: windowOf(task),
        }),
      ).toEqual([]);
    });

    it('SHOULD give a ONCE task a single outcome that stays OVERDUE', () => {
      const task = trash({
        frequency: { kind: RoutineFrequencyKind.ONCE },
        startDate: '2026-12-20',
      });
      const outcomes = countedOutcomes({ clock: CLOCK, marks: [], task, window: windowOf(task) });

      expect(outcomes).toEqual([
        { ahead: false, closed: false, date: '2026-12-20', state: OccurrenceStateValue.OVERDUE },
      ]);
    });
  });

  describe('offScheduleMarks', () => {
    it('SHOULD flag a mark on a day that is not due as NOT_DUE', () => {
      const task = trash();

      expect(
        offScheduleMarks({ marks: [done('2026-12-22')], task, window: windowOf(task) }),
      ).toEqual([{ date: '2026-12-22', reason: HistoryOffScheduleReason.NOT_DUE }]);
    });

    it('SHOULD flag marks before the schedule change, due or not', () => {
      const task = trash({ scheduleChangedOn: '2026-12-10' });
      const marks = [done('2026-12-08'), done('2026-12-07'), done('2026-12-11')];

      expect(offScheduleMarks({ marks, task, window: windowOf(task) })).toEqual([
        { date: '2026-12-07', reason: HistoryOffScheduleReason.BEFORE_SCHEDULE_CHANGE },
        { date: '2026-12-08', reason: HistoryOffScheduleReason.BEFORE_SCHEDULE_CHANGE },
      ]);
    });

    it('SHOULD never flag a future due date done ahead', () => {
      const task = trash();

      expect(
        offScheduleMarks({
          marks: [done('2026-12-28', '2026-12-24')],
          task,
          window: windowOf(task),
        }),
      ).toEqual([]);
    });

    it('SHOULD flag a TIMES_PER_WEEK mark only before the count-from day', () => {
      const task = goal(3, { scheduleChangedOn: '2026-12-10' });
      const marks = [done('2026-12-08'), done('2026-12-22')];

      expect(offScheduleMarks({ marks, task, window: windowOf(task) })).toEqual([
        { date: '2026-12-08', reason: HistoryOffScheduleReason.BEFORE_SCHEDULE_CHANGE },
      ]);
    });
  });

  describe('dayActions', () => {
    const task = trash();

    function actions(input: {
      date: string;
      mark?: null | ReturnType<typeof done>;
      readOnly?: boolean;
      state: OccurrenceStateValue;
    }) {
      return dayActions({ clock: CLOCK, mark: null, readOnly: false, task, ...input });
    }

    it('SHOULD offer UNDO on a mark inside the window', () => {
      expect(
        actions({ date: '2026-12-22', mark: done('2026-12-22'), state: OccurrenceStateValue.DONE }),
      ).toEqual([HistoryAction.UNDO]);
      expect(
        actions({
          date: '2026-12-17',
          mark: skipped('2026-12-17'),
          state: OccurrenceStateValue.SKIPPED,
        }),
      ).toEqual([HistoryAction.UNDO]);
    });

    it('SHOULD offer nothing for a mark older than the window', () => {
      expect(
        actions({ date: '2026-12-16', mark: done('2026-12-16'), state: OccurrenceStateValue.DONE }),
      ).toEqual([]);
      expect(
        actions({ date: '2026-12-09', mark: done('2026-12-09'), state: OccurrenceStateValue.DONE }),
      ).toEqual([]);
    });

    it('SHOULD offer MARK_DONE and SKIP on a missed date inside the window only', () => {
      expect(actions({ date: '2026-12-21', state: OccurrenceStateValue.MISSED })).toEqual([
        HistoryAction.MARK_DONE,
        HistoryAction.SKIP,
      ]);
      expect(actions({ date: '2026-12-14', state: OccurrenceStateValue.MISSED })).toEqual([]);
    });

    it('SHOULD offer nothing for PENDING or when read only', () => {
      expect(actions({ date: '2026-12-25', state: OccurrenceStateValue.PENDING })).toEqual([]);
      expect(
        actions({
          date: '2026-12-22',
          mark: done('2026-12-22'),
          readOnly: true,
          state: OccurrenceStateValue.DONE,
        }),
      ).toEqual([]);
    });

    it('SHOULD offer UNDO on a TIMES_PER_WEEK mark in the window', () => {
      expect(
        dayActions({
          clock: CLOCK,
          date: '2026-12-22',
          mark: done('2026-12-22'),
          readOnly: false,
          state: OccurrenceStateValue.DONE,
          task: goal(3),
        }),
      ).toEqual([HistoryAction.UNDO]);
    });
  });

  describe('daysEarly', () => {
    it('SHOULD count the days a DONE mark came early', () => {
      expect(daysEarly(done('2026-12-18', '2026-12-17'), '2026-12-18')).toBe(1);
      expect(daysEarly(done('2026-12-18'), '2026-12-18')).toBeUndefined();
      expect(daysEarly(skipped('2026-12-18'), '2026-12-18')).toBeUndefined();
      expect(daysEarly(null, '2026-12-18')).toBeUndefined();
    });
  });
});
