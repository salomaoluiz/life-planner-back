import { RecurrenceUnit, RoutineFrequencyKind, RoutineRotationUnit } from '@routine/domain/enum';
import * as schedule from '@routine/domain/service/RoutineSchedule';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';

import { ROTATION_TURN_FIXTURES } from './fixtures';
import { nextAfter, nextTurns, turnOn, turnPositionOn } from './index';

const WEEKLY_MWF: schedule.ScheduledTask = {
  endDate: null,
  frequency: {
    interval: 1,
    kind: RoutineFrequencyKind.INTERVAL,
    unit: RecurrenceUnit.WEEK,
    weekdays: [1, 3, 5],
  },
  startDate: '2026-12-21',
};
const DAILY: schedule.ScheduledTask = {
  endDate: null,
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-12-01',
};

function ids(size: number): string[] {
  return Array.from({ length: size }, (_, index) => `member-${index}`);
}

describe('RotationTurn', () => {
  describe('shared fixtures', () => {
    for (const fixture of ROTATION_TURN_FIXTURES) {
      it.each(Object.entries(fixture.expected))(
        `SHOULD answer ${fixture.name}: %s -> %s`,
        (date, expected) => {
          expect(turnOn(fixture.task, fixture.rotation, date)).toBe(expected);
        },
      );
    }
  });

  describe('negative turns before the anchor', () => {
    it.each([2, 3, 7, 20])(
      'SHOULD land on the right member for k = -1, -n, -(n+1) with n = %s',
      (size) => {
        const rotation: RoutineRotation = {
          anchorDate: '2026-12-31',
          anchorPosition: 0,
          memberIds: ids(size),
          unit: RoutineRotationUnit.OCCURRENCE,
        };

        expect(turnPositionOn(DAILY, rotation, '2026-12-30')).toBe(size - 1);
        expect(turnPositionOn(DAILY, rotation, '2026-12-31')).toBe(0);

        function dayBefore(offset: number): string {
          return new Date(Date.UTC(2026, 11, 31 - offset)).toISOString().slice(0, 10);
        }

        if (size + 1 <= 30) {
          expect(turnPositionOn(DAILY, rotation, dayBefore(size))).toBe(0);
          expect(turnPositionOn(DAILY, rotation, dayBefore(size + 1))).toBe(size - 1);
        }
      },
    );

    it('SHOULD count periods backwards for the WEEK unit', () => {
      const rotation: RoutineRotation = {
        anchorDate: '2026-12-28',
        anchorPosition: 0,
        memberIds: ['A', 'B'],
        unit: RoutineRotationUnit.WEEK,
      };

      expect(turnOn(DAILY, rotation, '2026-12-27')).toBe('B');
      expect(turnOn(DAILY, rotation, '2026-12-21')).toBe('B');
      expect(turnOn(DAILY, rotation, '2026-12-20')).toBe('A');
    });
  });

  it('SHOULD answer a far future date without listing days', () => {
    const rotation: RoutineRotation = {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['A', 'B', 'C'],
      unit: RoutineRotationUnit.OCCURRENCE,
    };
    const target = '2036-12-24';
    // Brute force reference, computed before the spy is installed.
    const before = schedule.dueDatesBetween(WEEKLY_MWF, '2026-12-21', '2036-12-23').length;
    const spy = jest.spyOn(schedule, 'dueDatesBetween');

    expect(schedule.isDueOn(WEEKLY_MWF, target)).toBe(true);
    expect(turnPositionOn(WEEKLY_MWF, rotation, target)).toBe(before % 3);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('SHOULD give a TIMES_PER_WEEK week one turn and the next week the next person', () => {
    const task: schedule.ScheduledTask = {
      endDate: null,
      frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
      startDate: '2026-12-21',
    };
    const rotation: RoutineRotation = {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['A', 'B', 'C'],
      unit: RoutineRotationUnit.WEEK,
    };

    expect(turnOn(task, rotation, '2026-12-26')).toBe('A');
    expect(turnOn(task, rotation, '2026-12-29')).toBe('B');
    expect(turnOn(task, rotation, '2027-01-05')).toBe('C');
    expect(turnOn(task, rotation, '2026-12-20')).toBeNull();
  });

  it('SHOULD skip months without a due day for the MONTH unit', () => {
    const task: schedule.ScheduledTask = {
      endDate: null,
      frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
      startDate: '2026-12-10',
    };
    const rotation: RoutineRotation = {
      anchorDate: '2026-12-10',
      anchorPosition: 0,
      memberIds: ['A', 'B'],
      unit: RoutineRotationUnit.MONTH,
    };

    expect(turnOn(task, rotation, '2027-02-10')).toBe('B');
    expect(turnOn(task, rotation, '2027-04-10')).toBe('A');
  });

  it('SHOULD answer null for a non-due date and for empty members', () => {
    const rotation: RoutineRotation = {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: [],
      unit: RoutineRotationUnit.OCCURRENCE,
    };

    expect(turnOn(WEEKLY_MWF, rotation, '2026-12-21')).toBeNull();
    expect(turnOn(WEEKLY_MWF, { ...rotation, memberIds: ['A', 'B'] }, '2026-12-22')).toBeNull();
  });

  describe('nextAfter / nextTurns', () => {
    const rotation: RoutineRotation = {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['A', 'B', 'C'],
      unit: RoutineRotationUnit.OCCURRENCE,
    };

    it('SHOULD answer the next due day and its person', () => {
      expect(nextAfter(WEEKLY_MWF, rotation, '2026-12-21')).toEqual({
        date: '2026-12-23',
        userId: 'B',
      });
      expect(nextAfter(WEEKLY_MWF, rotation, '2026-12-25')).toEqual({
        date: '2026-12-28',
        userId: 'A',
      });
    });

    it('SHOULD answer null for an ended task', () => {
      const ended = { ...WEEKLY_MWF, endDate: '2026-12-25' };

      expect(nextAfter(ended, rotation, '2026-12-25')).toBeNull();
    });

    it('SHOULD list the next turns', () => {
      expect(nextTurns(WEEKLY_MWF, rotation, '2026-12-22', 3)).toEqual([
        { date: '2026-12-23', userId: 'B' },
        { date: '2026-12-25', userId: 'C' },
        { date: '2026-12-28', userId: 'A' },
      ]);
    });

    it('SHOULD leave the next person unchanged whatever happens to the previous one', () => {
      // The turn is a function of the calendar only: it takes no mark as input.
      expect(turnOn(WEEKLY_MWF, rotation, '2026-12-25')).toBe('C');
    });
  });

  describe('periods of a task without a daily pattern', () => {
    const weekly: RoutineRotation = {
      anchorDate: '2026-12-21',
      anchorPosition: 1,
      memberIds: ['A', 'B', 'C'],
      unit: RoutineRotationUnit.WEEK,
    };

    it('SHOULD count no period WHEN a one-off task is not due before its day', () => {
      const once: schedule.ScheduledTask = {
        endDate: null,
        frequency: { kind: RoutineFrequencyKind.ONCE },
        startDate: '2026-12-30',
      };

      expect(turnOn(once, weekly, '2026-12-30')).toBe('B');
    });

    it('SHOULD scan the periods WHEN the recurrence unit is a year', () => {
      const yearly: schedule.ScheduledTask = {
        endDate: null,
        frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.YEAR },
        startDate: '2026-12-30',
      };

      expect(turnOn(yearly, weekly, '2026-12-30')).toBe('B');
    });
  });
});
