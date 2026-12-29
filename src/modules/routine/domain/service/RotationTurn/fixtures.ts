import { RecurrenceUnit, RoutineFrequencyKind, RoutineRotationUnit } from '@routine/domain/enum';
import { ScheduledTask } from '@routine/domain/service/RoutineSchedule';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';

// Spec 175 acceptance as values; the front copies this table (keep in step: same inputs, same outputs).
export interface RotationTurnFixture {
  expected: Record<string, null | string>;
  name: string;
  rotation: RoutineRotation;
  task: ScheduledTask;
}

function weekly(interval: number, weekdays: number[], startDate = '2026-12-21'): ScheduledTask {
  return {
    endDate: null,
    frequency: {
      interval,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays,
    },
    startDate,
  };
}

export const ROTATION_TURN_FIXTURES: RotationTurnFixture[] = [
  {
    expected: {
      '2026-12-16': 'B',
      '2026-12-18': 'C',
      '2026-12-21': 'A',
      '2026-12-22': null,
      '2026-12-23': 'B',
      '2026-12-25': 'C',
      '2026-12-28': 'A',
    },
    name: 'OCCURRENCE Mon/Wed/Fri, three members, anchor Monday 21',
    rotation: {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['A', 'B', 'C'],
      unit: RoutineRotationUnit.OCCURRENCE,
    },
    task: weekly(1, [1, 3, 5], '2026-12-14'),
  },
  {
    expected: {
      '2026-12-21': 'A',
      '2026-12-24': 'A',
      '2026-12-27': 'A',
      '2026-12-28': 'B',
      '2027-01-03': 'B',
      '2027-01-04': 'A',
    },
    name: 'WEEK unit on a daily task, two members',
    rotation: {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['A', 'B'],
      unit: RoutineRotationUnit.WEEK,
    },
    task: {
      endDate: null,
      frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
      startDate: '2026-12-21',
    },
  },
  {
    expected: {
      '2026-12-21': 'A',
      '2027-01-04': 'B',
      '2027-01-18': 'A',
    },
    name: 'every 2 weeks, rotate each week: only weeks with a due day count',
    rotation: {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['A', 'B'],
      unit: RoutineRotationUnit.WEEK,
    },
    task: weekly(2, [1], '2026-12-21'),
  },
  {
    expected: {
      '2027-01-31': 'A',
      '2027-02-28': 'B',
      '2027-03-31': 'C',
      '2027-04-30': 'A',
    },
    name: 'MONTH unit on a day-31 monthly task',
    rotation: {
      anchorDate: '2027-01-31',
      anchorPosition: 0,
      memberIds: ['A', 'B', 'C'],
      unit: RoutineRotationUnit.MONTH,
    },
    task: {
      endDate: null,
      frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
      startDate: '2027-01-31',
    },
  },
  {
    expected: {
      '2026-12-21': 'C',
      '2026-12-23': 'A',
      '2026-12-25': 'B',
    },
    name: 'anchorPosition 2 of 3 wraps',
    rotation: {
      anchorDate: '2026-12-21',
      anchorPosition: 2,
      memberIds: ['A', 'B', 'C'],
      unit: RoutineRotationUnit.OCCURRENCE,
    },
    task: weekly(1, [1, 3, 5]),
  },
  {
    expected: {
      '2026-12-21': 'A',
      '2026-12-23': 'A',
      '2026-12-27': 'A',
      '2026-12-28': 'B',
      '2027-01-06': 'A',
    },
    name: 'TIMES_PER_WEEK: every date of the week has the turn of the week',
    rotation: {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds: ['A', 'B'],
      unit: RoutineRotationUnit.WEEK,
    },
    task: {
      endDate: null,
      frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
      startDate: '2026-12-21',
    },
  },
];
