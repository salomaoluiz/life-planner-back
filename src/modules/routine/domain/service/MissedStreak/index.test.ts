import { DayTask } from '@routine/domain/entity/DayTask';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import type { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineAssignmentMode,
  RoutineMarkStatus,
  RoutineRotationUnit,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  dailyFamilyTask,
  mark,
  rotatingTask,
  STREAK_CLOCK,
  STREAK_TODAY,
  weeklyTask,
} from './fixtures';
import { buildAlerts, closedOccurrences } from './index';

function alertsFor(items: ReturnType<typeof closed>, members = ['user-a', 'user-b']) {
  return buildAlerts({ closed: items, memberIds: new Set(members), taskId: 'task-1' });
}
function closed(
  task: DayTask,
  marks: RoutineTaskMarkEntity[] = [],
  overrides: ReadonlyMap<string, RoutineTurnOverride> = new Map(),
) {
  return closedOccurrences({ clock: STREAK_CLOCK, marks, overrides, task, today: STREAK_TODAY });
}
describe('closedOccurrences', () => {
  it('SHOULD list done, skipped AND missed dates, never overdue or pending ones', () => {
    const items = closed(dailyFamilyTask({ startDate: '2026-12-20' }), [
      mark('2026-12-21', RoutineMarkStatus.DONE),
      mark('2026-12-22', RoutineMarkStatus.SKIPPED),
    ]);

    expect(items.map((item) => `${item.dueDate}:${item.outcome}`)).toEqual([
      '2026-12-20:MISSED',
      '2026-12-21:DONE',
      '2026-12-22:SKIPPED',
    ]);
  });

  it('SHOULD ignore the 61st day AND count the 60th', () => {
    const dates = closed(dailyFamilyTask()).map((item) => item.dueDate);

    expect(dates).not.toContain('2026-10-22');
    expect(dates).toContain('2026-10-24');
    expect(dates[0]).toBe('2026-10-24');
  });

  it('SHOULD return nothing for a personal routine AND for an archived task', () => {
    const personal = dailyFamilyTask({
      routine: { ...dailyFamilyTask().routine, ownerType: OwnerType.USER },
    });

    expect(closed(personal)).toEqual([]);
    expect(closed(dailyFamilyTask({ archivedAt: new Date() }))).toEqual([]);
    expect(
      closed(dailyFamilyTask({ routine: { ...dailyFamilyTask().routine, archived: true } })),
    ).toEqual([]);
  });

  it('SHOULD give nothing for a task counting from the last time done (spec 185)', () => {
    expect(
      closed(
        dailyFamilyTask({
          scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
          startDate: '2026-12-01',
        }),
      ),
    ).toEqual([]);
  });

  it('SHOULD prefer the stored turn over the rotation turn', () => {
    const items = closed(rotatingTask({ startDate: '2026-12-21' }), [
      mark('2026-12-21', RoutineMarkStatus.DONE, { turnUserId: 'user-b' }),
    ]);

    expect(items.find((item) => item.dueDate === '2026-12-21')?.ownerUserId).toBe('user-b');
    expect(items.find((item) => item.dueDate === '2026-12-22')?.ownerUserId).toBe('user-b');
  });

  it('SHOULD use the override owner for the overridden date', () => {
    const overrides = new Map([
      [
        ownerKey('task-1', '2026-12-22'),
        overrideFixture({ dueDate: '2026-12-22', taskId: 'task-1', userId: 'user-b' }),
      ],
    ]);
    const items = closed(dailyFamilyTask({ startDate: '2026-12-21' }), [], overrides);

    expect(items.find((item) => item.dueDate === '2026-12-22')?.ownerUserId).toBe('user-b');
    expect(items.find((item) => item.dueDate === '2026-12-21')?.ownerUserId).toBe('user-a');
  });

  describe('TIMES_PER_WEEK', () => {
    it('SHOULD count ended weeks once, dated at the Sunday, never the current week', () => {
      const items = closed(weeklyTask({ startDate: '2026-11-30' }), [
        mark('2026-12-01', RoutineMarkStatus.DONE),
        mark('2026-12-02', RoutineMarkStatus.DONE),
        mark('2026-12-03', RoutineMarkStatus.DONE),
        mark('2026-12-08', RoutineMarkStatus.DONE),
      ]);

      expect(items.map((item) => `${item.dueDate}:${item.outcome}`)).toEqual([
        '2026-12-20:MISSED',
        '2026-12-13:MISSED',
        '2026-12-06:DONE',
      ]);
    });

    it('SHOULD skip the partial first week of a task that started on Wednesday', () => {
      const items = closed(weeklyTask({ startDate: '2026-12-09' }));

      expect(items.map((item) => item.dueDate)).toEqual(['2026-12-20']);
    });

    it('SHOULD skip a week the task ended in the middle of', () => {
      const items = closed(weeklyTask({ endDate: '2026-12-16', startDate: '2026-11-30' }));

      expect(items.map((item) => item.dueDate)).toEqual(['2026-12-13', '2026-12-06']);
    });

    it('SHOULD use the owner of the Monday for a rotation', () => {
      const items = closed(
        weeklyTask({
          assigneeIds: [],
          assignmentMode: RoutineAssignmentMode.ROTATION,
          rotation: {
            ...(rotatingTask().rotation as NonNullable<DayTask['rotation']>),
            unit: RoutineRotationUnit.WEEK,
          },
          startDate: '2026-12-01',
        }),
      );

      expect(items.every((item) => item.ownerUserId !== null)).toBe(true);
    });
  });
});

describe('buildAlerts', () => {
  it('SHOULD alert at 3 missed turns, dates newest first', () => {
    const items = closed(dailyFamilyTask({ startDate: '2026-12-20' }));

    expect(alertsFor(items)).toEqual([
      { count: 3, dueDates: ['2026-12-22', '2026-12-21', '2026-12-20'], userId: 'user-a' },
    ]);
  });

  it('SHOULD return the real count with four misses', () => {
    const items = closed(dailyFamilyTask({ startDate: '2026-12-19' }));

    expect(alertsFor(items)[0]).toMatchObject({ count: 4 });
    expect(alertsFor(items)[0].dueDates).toHaveLength(4);
  });

  it('SHOULD reset when someone else did the newest turn of the member', () => {
    const items = closed(dailyFamilyTask({ startDate: '2026-12-18' }), [
      mark('2026-12-22', RoutineMarkStatus.DONE, { doneById: 'user-b', turnUserId: 'user-a' }),
    ]);

    expect(alertsFor(items)).toEqual([]);
  });

  it('SHOULD let a skip cut the count', () => {
    const two = closed(dailyFamilyTask({ startDate: '2026-12-19' }), [
      mark('2026-12-20', RoutineMarkStatus.SKIPPED),
    ]);
    const three = closed(dailyFamilyTask({ startDate: '2026-12-18' }), [
      mark('2026-12-18', RoutineMarkStatus.SKIPPED),
    ]);

    expect(alertsFor(two)).toEqual([]);
    expect(alertsFor(three)[0]).toMatchObject({ count: 4 });
  });

  it('SHOULD ignore the newest overdue occurrence of today', () => {
    const items = closed(dailyFamilyTask({ startDate: '2026-12-20' }));

    expect(items.find((item) => item.dueDate === STREAK_TODAY)).toBeUndefined();
    expect(alertsFor(items)[0]).toMatchObject({ count: 3 });
  });

  it('SHOULD give no alert to a member who left', () => {
    expect(alertsFor(closed(dailyFamilyTask({ startDate: '2026-12-18' })), ['user-b'])).toEqual([]);
  });

  it('SHOULD alert the single assignee but never "any member" or several assignees', () => {
    expect(alertsFor(closed(dailyFamilyTask({ startDate: '2026-12-18' })))).toHaveLength(1);
    expect(
      alertsFor(closed(dailyFamilyTask({ assigneeIds: [], startDate: '2026-12-18' }))),
    ).toEqual([]);
    expect(
      alertsFor(
        closed(dailyFamilyTask({ assigneeIds: ['user-a', 'user-b'], startDate: '2026-12-18' })),
      ),
    ).toEqual([]);
  });

  it('SHOULD alert a rotation member only for their own turns', () => {
    const items = closed(rotatingTask({ startDate: '2026-12-18' }));

    // Anchor 21 = user-a: user-b owns 18, 20 and 22 (three misses), user-a only 19 and 21.
    expect(alertsFor(items)).toEqual([
      { count: 3, dueDates: ['2026-12-22', '2026-12-20', '2026-12-18'], userId: 'user-b' },
    ]);
  });

  it('SHOULD alert after three ended weeks with a shortfall AND not after a met week', () => {
    const missing = closed(weeklyTask({ startDate: '2026-11-30' }));

    expect(alertsFor(missing)[0]).toMatchObject({ count: 3 });

    const met = closed(weeklyTask({ startDate: '2026-11-30' }), [
      mark('2026-12-15', RoutineMarkStatus.DONE),
      mark('2026-12-16', RoutineMarkStatus.DONE),
      mark('2026-12-17', RoutineMarkStatus.DONE),
    ]);

    expect(alertsFor(met)).toEqual([]);
  });
});
