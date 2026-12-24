import { OccurrenceStateValue, RoutineDayPeriod, RoutineTimeKind } from '@routine/domain/enum';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

import {
  comparePending,
  compareWeekGoals,
  HomePendingSortable,
  HomeWeekGoalSortable,
} from './index';

function exact(time: string): TaskTimeOfDay {
  return { kind: RoutineTimeKind.EXACT, time };
}
function goal(id: string, done: number, target: number, name = id): HomeWeekGoalSortable {
  return { task: { id, name }, week: { done, target } };
}
function pending(
  id: string,
  time: TaskTimeOfDay,
  extra: { name?: string; state?: OccurrenceStateValue } = {},
): HomePendingSortable {
  return {
    state: extra.state ?? OccurrenceStateValue.PENDING,
    task: { id, name: extra.name ?? id, time },
  };
}
function period(value: RoutineDayPeriod): TaskTimeOfDay {
  return { kind: RoutineTimeKind.PERIOD, period: value };
}
const any: TaskTimeOfDay = { kind: RoutineTimeKind.ANY };

describe('RoutineHomeOrder', () => {
  describe('comparePending', () => {
    it('SHOULD order EXACT by time, then PERIOD morning to evening, then ANY', () => {
      const rows = [
        pending('any', any),
        pending('evening', period(RoutineDayPeriod.EVENING)),
        pending('t19', exact('19:00')),
        pending('morning', period(RoutineDayPeriod.MORNING)),
        pending('t08', exact('08:30')),
        pending('afternoon', period(RoutineDayPeriod.AFTERNOON)),
      ];

      expect(rows.sort(comparePending).map((row) => row.task.id)).toEqual([
        't08',
        't19',
        'morning',
        'afternoon',
        'evening',
        'any',
      ]);
    });

    it('SHOULD put an overdue ANY task before a pending EXACT one', () => {
      const rows = [
        pending('exact', exact('07:00')),
        pending('late', any, { state: OccurrenceStateValue.OVERDUE }),
      ];

      expect(rows.sort(comparePending).map((row) => row.task.id)).toEqual(['late', 'exact']);
    });

    it('SHOULD break ties by the name (accents and case ignored) and then by the id', () => {
      const rows = [
        pending('c', any, { name: 'Zebra' }),
        pending('b', any, { name: 'Água' }),
        pending('a2', any, { name: 'agua' }),
        pending('a1', any, { name: 'agua' }),
      ];

      expect(rows.sort(comparePending).map((row) => row.task.id)).toEqual(['a1', 'a2', 'b', 'c']);
    });

    it('SHOULD order two overdue rows by their time', () => {
      const rows = [
        pending('b', exact('10:00'), { state: OccurrenceStateValue.OVERDUE }),
        pending('a', exact('09:00'), { state: OccurrenceStateValue.OVERDUE }),
      ];

      expect(rows.sort(comparePending).map((row) => row.task.id)).toEqual(['a', 'b']);
    });
  });

  describe('compareWeekGoals', () => {
    it('SHOULD put the goal furthest from its target first', () => {
      const rows = [goal('a', 2, 3), goal('b', 0, 3), goal('c', 1, 2), goal('d', 1, 6)];

      expect(rows.sort(compareWeekGoals).map((row) => row.task.id)).toEqual(['b', 'd', 'c', 'a']);
    });

    it('SHOULD break ties by the name and then by the id', () => {
      const rows = [goal('z', 1, 3, 'Gym'), goal('y', 2, 6, 'gym'), goal('x', 1, 3, 'Água')];

      expect(rows.sort(compareWeekGoals).map((row) => row.task.id)).toEqual(['x', 'y', 'z']);
    });
  });
});
