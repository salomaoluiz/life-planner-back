import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { dayTaskFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  HistoryPeriod,
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { attach } from '@routine/domain/service/FloatingSchedule';
import { buildOverdue } from '@routine/domain/service/OverdueList';
import { buildReportUnits } from '@routine/domain/service/ReportOccurrences';
import { REPORT_CLOCK, REPORT_ZONE } from '@routine/domain/service/ReportOccurrences/fixtures';
import { assertValid } from '@routine/domain/service/RotationRules';
import { nextTurns, turnOn } from '@routine/domain/service/RotationTurn';
import { loadsForWeek, weekRangeOf } from '@routine/domain/service/RoutineLoad';
import { overviewOf } from '@routine/domain/service/RoutineSummary';
import { changesDueDates } from '@routine/domain/service/ScheduleChange';
import { completion } from '@routine/domain/service/TaskCompletion';
import { summarize } from '@routine/domain/service/TaskHistoryStats';
import { countedOutcomes } from '@routine/domain/service/TaskOccurrenceOutcomes';
import {
  CLOCK,
  done,
  skipped,
  windowOf,
} from '@routine/domain/service/TaskOccurrenceOutcomes/fixtures';
import { streakAndRecord } from '@routine/domain/service/TaskStreak';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { doneMark, floatingFrequency, floatingTask } from './fixtures';

const MONTH = floatingFrequency(RecurrenceUnit.MONTH, 3);
const DAY_X10 = floatingFrequency(RecurrenceUnit.DAY, 10);

function stats(task: ReturnType<typeof taskWith>, marks: ReturnType<typeof done>[]) {
  const window = windowOf(task);
  const outcomes = countedOutcomes({ clock: CLOCK, marks, task, window });

  return { outcomes, ...streakAndRecord({ outcomes, window }), window };
}
function taskWith(marks: ReturnType<typeof done>[]) {
  return attach(
    taskFixture({
      frequency: DAY_X10,
      lastDoneBefore: '2026-11-01',
      scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
      startDate: '2026-11-01',
    }),
    marks.map((mark) => ({ doneOn: mark.doneOn, dueDate: mark.dueDate, status: mark.status })),
  );
}

describe('rotation on a task counting from the last time done (AC 203)', () => {
  const rotation = {
    anchorDate: '2026-11-12',
    anchorPosition: 0,
    memberIds: ['A', 'B'],
    unit: RoutineRotationUnit.OCCURRENCE,
  };

  it.each([
    [0, 'A', 'B'],
    [1, 'B', 'A'],
    [2, 'A', 'B'],
  ])('SHOULD put the open date after %s closed marks on %s and alternate', (closed, open, next) => {
    const task = attach(floatingTask({ lastDoneBefore: '2026-08-12' }), [
      doneMark('2026-08-12', '2026-08-12', closed),
    ]);
    const openDate = nextTurns(task, rotation, '2026-09-01', 2);

    expect(openDate.map((turn) => turn.userId)).toEqual([open, next]);
  });

  it('SHOULD refuse a week or month rotation unit and accept an occurrence one', () => {
    const base = {
      familyMemberIds: ['A', 'B'],
      floating: true,
      frequencyKind: RoutineFrequencyKind.INTERVAL,
      hasAssignees: false,
      ownerType: OwnerType.FAMILY,
    };
    function codeFor(value: RoutineRotationUnit): RoutineErrorCode | undefined {
      try {
        assertValid({ ...base, rotation: { memberIds: ['A', 'B'], unit: value } });
      } catch (error) {
        return (error as RoutineError).code;
      }

      return undefined;
    }

    expect(codeFor(RoutineRotationUnit.OCCURRENCE)).toBeUndefined();
    expect(codeFor(RoutineRotationUnit.MONTH)).toBe(RoutineErrorCode.ROTATION_UNIT_NOT_ALLOWED);
    expect(codeFor(RoutineRotationUnit.WEEK)).toBe(RoutineErrorCode.ROTATION_UNIT_NOT_ALLOWED);
  });

  it('SHOULD give nobody the turn on a date that is not due', () => {
    const task = attach(floatingTask({ lastDoneBefore: '2026-08-12' }), []);

    expect(turnOn(task, rotation, '2026-12-01')).toBeNull();
  });
});

describe('streak and rate counting from the last time done', () => {
  it('SHOULD count on time, break on a late done, pass over a skip and count ahead as on time', () => {
    const marks = [
      done('2026-11-11'),
      done('2026-11-21', '2026-11-20'),
      skipped('2026-11-30'),
      done('2026-12-10', '2026-12-13'),
      done('2026-12-23'),
    ];
    const { outcomes, record, streak } = stats(taskWith(marks), marks);

    expect(outcomes.filter((outcome) => outcome.late).map((outcome) => outcome.daysLate)).toEqual([
      3,
    ]);
    expect(streak.current).toBe(1);
    expect(record.length).toBe(2);
    expect(outcomes.some((outcome) => outcome.state === 'MISSED')).toBe(false);
  });

  it('SHOULD answer a 67 percent rate for 2 on time of 3 done', () => {
    const marks = [done('2026-12-01'), done('2026-12-11', '2026-12-14'), done('2026-12-21')];
    const task = taskWith(marks);
    const { outcomes, window } = stats(task, marks);

    expect(completion({ key: HistoryPeriod.D30, outcomes, task, weeks: [], window }).rate).toBe(67);
    expect(summarize({ clock: CLOCK, marks, task, window })?.rate30).toBe(67);
  });
});

describe('report counting from the last time done', () => {
  it('SHOULD answer 50 percent for one late and one on time done, with nothing missed', () => {
    const family = dayTaskFixture({
      frequency: DAY_X10,
      id: 'task-1',
      lastDoneBefore: '2026-11-30',
      scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
      startDate: '2026-11-30',
    });
    const marks = [
      {
        doneById: 'u1',
        doneOn: '2026-12-13',
        dueDate: '2026-12-10',
        status: 'DONE',
        taskId: 'task-1',
        turnUserId: null,
        weight: null,
      },
      {
        doneById: 'u1',
        doneOn: '2026-12-23',
        dueDate: '2026-12-23',
        status: 'DONE',
        taskId: 'task-1',
        turnUserId: null,
        weight: null,
      },
    ] as Parameters<typeof buildReportUnits>[0]['marks'];
    const task = attach(family, marks);
    const { units } = buildReportUnits({
      clock: REPORT_CLOCK,
      from: '2026-12-01',
      marks,
      overrides: new Map(),
      tasks: [task],
      timeZone: REPORT_ZONE,
      until: '2026-12-24',
    });

    expect(units.map((unit) => unit.outcome)).toEqual(['DONE', 'DONE']);
    expect(overviewOf(units)).toMatchObject({ done: 2, missed: 0, rate: 50 });
  });
});

describe('load, overdue and schedule change', () => {
  it('SHOULD count a projected date inside the week for the load', () => {
    const task = attach(floatingTask({ frequency: DAY_X10, lastDoneBefore: '2026-12-14' }), [
      doneMark('2026-12-14'),
    ]);
    const { members } = loadsForWeek({
      memberIds: ['A'],
      tasks: [
        {
          assigneeIds: ['A'],
          assignmentMode: RoutineAssignmentMode.ASSIGNEES,
          endDate: null,
          floating: task.floating,
          frequency: DAY_X10,
          id: 'task-1',
          name: 'Filter',
          rotation: null,
          routineId: 'routine-1',
          routineName: 'House',
          startDate: task.startDate,
          weight: 1,
        },
      ],
      week: weekRangeOf('2026-12-21'),
    });

    expect(members.get('A')?.planned).toBe(1);
  });

  it('SHOULD list a 42 day old open date as overdue and never as missed', () => {
    const task = attach(
      dayTaskFixture({
        frequency: MONTH,
        id: 'task-1',
        lastDoneBefore: '2026-08-12',
        routine: {
          archived: false,
          color: '#4F5BD5',
          icon: 'clock-outline',
          id: 'routine-1',
          name: 'House',
          ownerId: 'family-1',
          ownerType: OwnerType.FAMILY,
        },
        scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        startDate: '2026-08-12',
      }),
      [],
    );
    const result = buildOverdue({
      clock: { minutes: 600, today: '2026-12-24' },
      marks: [],
      memberIds: new Set(['me']),
      memberIdsByFamily: new Map([['family-1', new Set(['me'])]]),
      now: new Date('2026-12-24T12:00:00.000Z'),
      overrides: new Map(),
      tasks: [task],
      viewerId: 'me',
    });

    expect(result.overdue.map((item) => item.dueDate)).toEqual(['2026-11-12']);
    expect(result.missed).toEqual([]);
    expect(result.alerts).toEqual([]);
  });

  it('SHOULD count a mode switch as a schedule change', () => {
    const shape = { frequency: DAY_X10, startDate: '2026-12-01' };

    expect(changesDueDates(shape, { ...shape, scheduleMode: 'FROM_LAST_DONE' })).toBe(true);
    expect(changesDueDates(shape, shape)).toBe(false);
  });
});
