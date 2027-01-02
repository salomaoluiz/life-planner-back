import { goalFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';

import {
  dailyTask,
  exactTask,
  familyRoutine,
  LINES_CLOCK,
  LINES_NOW,
  periodTask,
} from './fixtures';
import { buildDayLines } from './index';

const base = {
  clock: LINES_CLOCK,
  marks: [],
  memberIdsByFamily: new Map([['family-1', new Set(['ana', 'bia'])]]),
  mutedRoutineIds: new Set<string>(),
  now: LINES_NOW,
  overrides: new Map(),
  userId: 'ana',
};
// A task of a personal routine of ana, starting today so nothing is overdue.
function personal(task: ReturnType<typeof dailyTask>) {
  return {
    ...task,
    routine: { ...task.routine, ownerId: 'ana' },
    startDate: '2026-12-23',
  };
}

describe('buildDayLines', () => {
  it('SHOULD count five tasks of today, name the first three by time and count the timed ones', () => {
    const tasks = [
      exactTask('d', '20:00'),
      exactTask('a', '08:00'),
      exactTask('c', '12:30'),
      periodTask('p'),
      dailyTask('z'),
    ].map(personal);

    const { today } = buildDayLines({ ...base, tasks });

    expect(today).toEqual({
      count: 5,
      more: 2,
      names: [
        { name: 'a', time: '08:00' },
        { name: 'c', time: '12:30' },
        { name: 'd', time: '20:00' },
      ],
      timed: 3,
    });
  });

  it('SHOULD leave out muted routines, other people tasks and marked occurrences', () => {
    const mine = personal(exactTask('mine', '09:00'));
    const muted = {
      ...personal(exactTask('muted', '09:30')),
      routine: { ...mine.routine, id: 'routine-m' },
    };
    const theirs = {
      ...personal(exactTask('theirs', '09:45')),
      assigneeIds: ['bia'],
      routine: familyRoutine(),
    };
    const done = personal(exactTask('done', '10:00'));

    const { today } = buildDayLines({
      ...base,
      marks: [markFixture({ dueDate: '2026-12-23', taskId: 'done' })],
      mutedRoutineIds: new Set(['routine-m']),
      tasks: [mine, muted, theirs, done],
    });

    expect(today?.names).toEqual([{ name: 'mine', time: '09:00' }]);
  });

  it('SHOULD count an any-member and a several-assignees family task as mine', () => {
    const any = { ...personal(dailyTask('any')), routine: familyRoutine() };
    const several = {
      ...personal(dailyTask('several')),
      assigneeIds: ['ana', 'bia'],
      routine: familyRoutine(),
    };

    expect(buildDayLines({ ...base, tasks: [any, several] }).today?.count).toBe(2);
  });

  it('SHOULD count a TIMES_PER_WEEK task while its week target is open', () => {
    const weekly = {
      ...personal(dailyTask('weekly')),
      frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK as const, timesPerWeek: 2 },
    };
    const open = buildDayLines({ ...base, tasks: [weekly] });
    const reached = buildDayLines({
      ...base,
      marks: [
        markFixture({ dueDate: '2026-12-21', taskId: 'weekly' }),
        markFixture({ dueDate: '2026-12-22', id: 'm2', taskId: 'weekly' }),
      ],
      tasks: [weekly],
    });

    expect(open.today?.count).toBe(1);
    expect(reached.today).toBeNull();
  });

  it('SHOULD list the OVERDUE of the user, the last chance first, and never the MISSED ones', () => {
    function weekly(id: string, weekday: number) {
      return {
        ...dailyTask(id, { startDate: '2026-12-01' }),
        frequency: {
          interval: 1,
          kind: RoutineFrequencyKind.INTERVAL as const,
          unit: RecurrenceUnit.WEEK as const,
          weekdays: [weekday],
        },
        routine: { ...dailyTask('x').routine, ownerId: 'ana' },
      };
    }
    // Wednesday 12-23: the Tuesday occurrence of the 22nd is overdue until 12-29; the Thursday one of the 17th turns missed
    // tomorrow (last chance); the Thursday of the 10th is already missed.
    const { overdue } = buildDayLines({
      ...base,
      tasks: [weekly('tuesday', 2), weekly('thursday', 4)],
    });

    expect(overdue).toEqual({
      count: 2,
      lastChance: true,
      more: 0,
      names: [{ lastChance: true, name: 'thursday' }, { name: 'tuesday' }],
    });
  });

  it('SHOULD give null for both lines without tasks', () => {
    expect(buildDayLines({ ...base, tasks: [] })).toEqual({
      habits: null,
      overdue: null,
      today: null,
    });
  });
});

describe('buildDayLines habits (spec 191)', () => {
  it('SHOULD name up to 3 goal tasks with their goal and count the rest', () => {
    const tasks = ['a', 'b', 'c', 'd'].map((id) =>
      personal(dailyTask(id, { goal: goalFixture() })),
    );

    const { habits, today } = buildDayLines({ ...base, tasks });

    expect(habits).toEqual({
      count: 4,
      more: 1,
      names: [
        { goal: 8, name: 'a', unit: 'GLASSES' },
        { goal: 8, name: 'b', unit: 'GLASSES' },
        { goal: 8, name: 'c', unit: 'GLASSES' },
      ],
    });
    // A goal task counts in the plain line like any task.
    expect(today?.count).toBe(4);
  });

  it('SHOULD have no habits line without goal tasks', () => {
    expect(buildDayLines({ ...base, tasks: [personal(dailyTask('a'))] }).habits).toBeNull();
  });

  it('SHOULD keep the label of a custom unit', () => {
    const task = personal(
      dailyTask('a', {
        goal: goalFixture({ unit: 'CUSTOM' as never, unitLabel: 'voltas' }),
      }),
    );

    expect(buildDayLines({ ...base, tasks: [task] }).habits?.names[0]).toMatchObject({
      unit: 'CUSTOM',
      unitLabel: 'voltas',
    });
  });
});
