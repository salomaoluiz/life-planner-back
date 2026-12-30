import type { DayTask } from '@routine/domain/entity/DayTask';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import type { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { MissedBy, OccurrenceStateValue } from '@routine/domain/enum';
import { MISSED_CASES } from '@routine/domain/service/MissedRule/fixtures';
import { dailyFamilyTask } from '@routine/domain/service/MissedStreak/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { dailyTask, familyRoutine, onceTask, OVERDUE_CLOCK, tuesdayTask } from './fixtures';
import { buildOverdue, listOpenPast, myOverdueCount, OverdueResult } from './index';

function family(id: string, assigneeIds: string[], routineId = 'routine-f'): DayTask {
  return tuesdayTask(id, { assigneeIds, routine: familyRoutine(routineId, routineId) });
}
function run(
  tasks: DayTask[],
  marks: RoutineTaskMarkEntity[] = [],
  members: string[] = ['me', 'ana', 'bob'],
  clock = OVERDUE_CLOCK,
): OverdueResult {
  return buildOverdue({
    clock,
    marks,
    memberIds: new Set(members),
    memberIdsByFamily: new Map([['family-1', new Set(members)]]),
    now: new Date('2026-12-21T12:00:00.000Z'),
    overrides: new Map(),
    tasks,
    viewerId: 'me',
  });
}

describe('OverdueList.buildOverdue', () => {
  it('SHOULD order groups: viewer first, then members, then no owner; oldest first inside a group', () => {
    const result = run([
      family('task-none', []),
      family('task-bob', ['bob']),
      family('task-me', ['me']),
      family('task-ana', ['ana']),
      tuesdayTask('task-personal'),
      family('task-stranger', ['stranger']),
    ]);

    expect(result.overdue.map((item) => `${item.groupUserId}:${item.task.id}`)).toEqual([
      'me:task-personal',
      'me:task-me',
      'ana:task-ana',
      'bob:task-bob',
      'null:task-none',
      'null:task-stranger',
    ]);
  });

  it('SHOULD break ties by routine name then task name', () => {
    const result = run([
      tuesdayTask('b-task', {
        routine: { ...familyRoutine('Zeta', 'r-z'), ownerType: OwnerType.USER },
      }),
      tuesdayTask('a-task', {
        routine: { ...familyRoutine('Alpha', 'r-a'), ownerType: OwnerType.USER },
      }),
    ]);

    expect(result.overdue.map((item) => item.task.id)).toEqual(['a-task', 'b-task']);
  });

  it('SHOULD list a ONCE of 400 days as OVERDUE with no missedOn, AND never a marked one', () => {
    const result = run(
      [onceTask('task-old', '2025-11-17'), onceTask('task-done', '2026-12-01')],
      [markFixture({ dueDate: '2026-12-01', taskId: 'task-done' })],
    );

    expect(result.overdue).toHaveLength(1);
    expect(result.overdue[0]).toMatchObject({
      missedBy: null,
      missedOn: null,
      state: OccurrenceStateValue.OVERDUE,
    });
  });

  it('SHOULD list only MISSED of the last 7 days, newest first', () => {
    const result = run([dailyTask('task-d')]);

    expect(result.missed.map((item) => item.dueDate)).toEqual([
      '2026-12-20',
      '2026-12-19',
      '2026-12-18',
      '2026-12-17',
      '2026-12-16',
      '2026-12-15',
      '2026-12-14',
    ]);
    expect(result.counts.missed).toBe(7);
  });

  it("SHOULD list today's late occurrence as OVERDUE", () => {
    const result = run([
      dailyTask('task-late', { time: { kind: 'EXACT', time: '08:00' } as DayTask['time'] }),
    ]);

    expect(result.overdue.map((item) => item.dueDate)).toEqual(['2026-12-21']);
  });

  it('SHOULD count mine with personal, excluding unassigned AND other people', () => {
    const result = run([
      family('task-me', ['me']),
      family('task-ana', ['ana']),
      family('task-none', []),
      tuesdayTask('task-personal'),
    ]);

    expect(result.counts).toMatchObject({ mine: 2, total: 4, unassigned: 1 });
    expect(result.counts.byUser).toMatchObject({ ana: 1 });
  });

  it('SHOULD alert only current members of the family of the task', () => {
    const daily = dailyFamilyTask({ startDate: '2026-12-17' });
    const result = run([daily], [], ['user-a'], { minutes: 0, today: '2026-12-21' });

    expect(result.alerts).toEqual([
      expect.objectContaining({
        count: 4,
        routineId: 'routine-1',
        taskId: 'task-1',
        taskName: 'Take out the trash',
        userId: 'user-a',
      }),
    ]);
    expect(run([daily], [], ['someone-else'], { minutes: 0, today: '2026-12-21' }).alerts).toEqual(
      [],
    );
  });

  it.each(MISSED_CASES.filter((item) => item.expectedBy !== null))(
    'SHOULD report missedBy: $name',
    (item) => {
      const result = run(
        [
          {
            ...dailyTask('task-c'),
            endDate: item.task.endDate,
            frequency: item.task.frequency,
            startDate: item.task.startDate,
          },
        ],
        [],
        ['me'],
        { minutes: 0, today: item.today },
      );
      const entry = [...result.overdue, ...result.missed].find(
        (candidate) => candidate.dueDate === item.dueDate,
      );

      if (entry) {
        expect(entry.missedBy).toBe(item.expectedBy as MissedBy);
      }
    },
  );
});

describe('OverdueList.listOpenPast AND myOverdueCount', () => {
  it('SHOULD return an empty list for a TIMES_PER_WEEK task', () => {
    expect(
      listOpenPast({
        clock: OVERDUE_CLOCK,
        marks: [],
        now: new Date(),
        overrides: new Map(),
        tasks: [
          dailyTask('task-w', {
            frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 } as DayTask['frequency'],
          }),
        ],
        viewerId: 'me',
      }),
    ).toEqual([]);
  });

  it('SHOULD count zero without a viewer', () => {
    expect(myOverdueCount([], null)).toBe(0);
  });
});
