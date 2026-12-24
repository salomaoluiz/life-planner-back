import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { MissedBy, RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { ScheduledTask } from '@routine/domain/service/RoutineSchedule';

// Keep in step with the front (`routineMissedFixtures.ts`): the same cases expressed with `missedOn`.
export interface MissedCase {
  dueDate: string;
  expectedBy: MissedBy | null;
  expectedDay: null | string;
  missed: boolean;
  name: string;
  task: ScheduledTask;
  today: string;
}

const daily = taskFixture({
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-11-01',
});
const weeklyMonday = taskFixture({
  frequency: {
    interval: 1,
    kind: RoutineFrequencyKind.INTERVAL,
    unit: RecurrenceUnit.WEEK,
    weekdays: [1],
  },
  startDate: '2026-11-02',
});
const everyTwoWeeks = taskFixture({
  frequency: {
    interval: 2,
    kind: RoutineFrequencyKind.INTERVAL,
    unit: RecurrenceUnit.WEEK,
    weekdays: [6],
  },
  startDate: '2026-11-07',
});
const everyThreeDays = taskFixture({
  frequency: { interval: 3, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-12-01',
});
const monthly31 = taskFixture({
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
  startDate: '2026-10-31',
});

export const MISSED_CASES: MissedCase[] = [
  {
    dueDate: '2026-12-22',
    expectedBy: MissedBy.NEXT_OCCURRENCE,
    expectedDay: '2026-12-23',
    missed: true,
    name: 'daily due yesterday is missed today',
    task: daily,
    today: '2026-12-23',
  },
  {
    dueDate: '2026-12-22',
    expectedBy: MissedBy.NEXT_OCCURRENCE,
    expectedDay: '2026-12-23',
    missed: false,
    name: 'daily due yesterday is not missed yesterday itself',
    task: daily,
    today: '2026-12-22',
  },
  {
    // 2026-12-21 is a Monday.
    dueDate: '2026-12-21',
    expectedBy: MissedBy.DAYS_LIMIT,
    expectedDay: '2026-12-28',
    missed: false,
    name: 'weekly Monday due is not missed on Wednesday',
    task: weeklyMonday,
    today: '2026-12-23',
  },
  {
    dueDate: '2026-12-21',
    expectedBy: MissedBy.DAYS_LIMIT,
    expectedDay: '2026-12-28',
    missed: true,
    name: 'weekly Monday due is missed next Monday',
    task: weeklyMonday,
    today: '2026-12-28',
  },
  {
    // 2026-12-19 is a Saturday, the next one is 14 days later.
    dueDate: '2026-12-19',
    expectedBy: MissedBy.DAYS_LIMIT,
    expectedDay: '2026-12-26',
    missed: true,
    name: 'every 2 weeks Saturday is missed after 7 days',
    task: everyTwoWeeks,
    today: '2026-12-26',
  },
  {
    // Every 3 days from 2026-12-01: Tue 2026-12-22 is due, next Fri 2026-12-25.
    dueDate: '2026-12-22',
    expectedBy: MissedBy.NEXT_OCCURRENCE,
    expectedDay: '2026-12-25',
    missed: true,
    name: 'every 3 days due Tuesday is missed Friday',
    task: everyThreeDays,
    today: '2026-12-25',
  },
  {
    dueDate: '2026-12-22',
    expectedBy: MissedBy.NEXT_OCCURRENCE,
    expectedDay: '2026-12-25',
    missed: false,
    name: 'every 3 days due Tuesday is not missed Thursday',
    task: everyThreeDays,
    today: '2026-12-24',
  },
  {
    dueDate: '2026-12-22',
    expectedBy: MissedBy.DAYS_LIMIT,
    expectedDay: '2026-12-29',
    missed: false,
    name: 'endDate before the next due date falls back to 7 days',
    task: { ...everyThreeDays, endDate: '2026-12-23' },
    today: '2026-12-28',
  },
  {
    dueDate: '2026-12-22',
    expectedBy: MissedBy.DAYS_LIMIT,
    expectedDay: '2026-12-29',
    missed: true,
    name: 'endDate before the next due date: missed after 7 days',
    task: { ...everyThreeDays, endDate: '2026-12-23' },
    today: '2026-12-29',
  },
  {
    dueDate: '2026-11-30',
    expectedBy: MissedBy.DAYS_LIMIT,
    expectedDay: '2026-12-07',
    missed: true,
    name: 'monthly task is missed after 7 days',
    task: monthly31,
    today: '2026-12-07',
  },
  {
    dueDate: '2026-01-01',
    expectedBy: null,
    expectedDay: null,
    missed: false,
    name: 'ONCE is never missed',
    task: taskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE }, startDate: '2026-01-01' }),
    today: '2027-02-05',
  },
  {
    dueDate: '2026-12-21',
    expectedBy: null,
    expectedDay: null,
    missed: false,
    name: 'TIMES_PER_WEEK is never missed',
    task: taskFixture({
      frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
    }),
    today: '2026-12-30',
  },
  {
    // The Sao Paulo DST dates (2018-11-03 -> 04) are plain consecutive dates here.
    dueDate: '2018-11-03',
    expectedBy: MissedBy.NEXT_OCCURRENCE,
    expectedDay: '2018-11-04',
    missed: true,
    name: 'consecutive dates across a DST change',
    task: { ...daily, startDate: '2018-10-01' },
    today: '2018-11-04',
  },
];
