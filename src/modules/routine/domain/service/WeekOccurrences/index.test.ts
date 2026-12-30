import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  OccurrenceStateValue,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineWeekPersonKind,
} from '@routine/domain/enum';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';

import {
  CLOCK,
  familyTask,
  MEMBERS,
  NOW,
  personalTask,
  rotatingTask,
  VIEWER,
  WEEK,
  weeklyTask,
} from './fixtures';
import { buildWeek, orderPeople, WeekPerson } from './index';

function rowOn(result: ReturnType<typeof week>, taskId: string, dueDate: string) {
  return result.items.find((item) => item.task.id === taskId && item.dueDate === dueDate)
    ?.rowUserId;
}
function week(
  tasks: Parameters<typeof buildWeek>[0]['tasks'],
  extra: Partial<Parameters<typeof buildWeek>[0]> = {},
) {
  return buildWeek({
    clock: CLOCK,
    marks: [],
    memberIds: MEMBERS,
    now: NOW,
    overrides: new Map(),
    requests: [],
    showUnassigned: true,
    tasks,
    viewerId: VIEWER,
    week: WEEK,
    ...extra,
  });
}

describe('WeekOccurrences', () => {
  describe('orderPeople', () => {
    it('SHOULD list the viewer first, members by name, former members next', () => {
      const people: WeekPerson[] = [
        { kind: RoutineWeekPersonKind.FORMER_MEMBER, userId: 'f1' },
        { kind: RoutineWeekPersonKind.MEMBER, userId: 'm2' },
        { kind: RoutineWeekPersonKind.MEMBER, userId: 'm1' },
        { kind: RoutineWeekPersonKind.VIEWER, userId: 'v' },
        { kind: RoutineWeekPersonKind.FORMER_MEMBER, userId: 'f0' },
      ];
      const names = new Map([
        ['f0', 'Ana'],
        ['f1', 'Zeca'],
        ['m1', 'Zoe'],
        ['m2', 'Bia'],
        ['v', 'Zzz'],
      ]);

      expect(orderPeople(people, names).map((person) => person.userId)).toEqual([
        'v',
        'm2',
        'm1',
        'f0',
        'f1',
      ]);
    });
  });

  describe('rows', () => {
    it('SHOULD put a personal task in the viewer row even with another assignee id', () => {
      const result = week([personalTask('task-p', { assigneeIds: ['user-b'] })]);

      expect(result.items).toHaveLength(7);
      expect(result.items.every((item) => item.rowUserId === VIEWER)).toBe(true);
    });

    it('SHOULD put a family single-assignee task in the assignee row', () => {
      const result = week([familyTask('task-s', { assigneeIds: ['user-b'] })]);

      expect(result.items.every((item) => item.rowUserId === 'user-b')).toBe(true);
    });

    it('SHOULD use the rotation turn per date AND let a 177 override move Wednesday', () => {
      const plain = week([rotatingTask()]);

      expect(rowOn(plain, 'task-rot', '2026-12-21')).toBe('user-a');
      expect(rowOn(plain, 'task-rot', '2026-12-23')).toBe('user-b');
      expect(rowOn(plain, 'task-rot', '2026-12-25')).toBe('user-c');

      const moved = week([rotatingTask()], {
        overrides: new Map([
          [
            ownerKey('task-rot', '2026-12-23'),
            overrideFixture({ dueDate: '2026-12-23', taskId: 'task-rot', userId: 'user-c' }),
          ],
        ]),
      });

      expect(rowOn(moved, 'task-rot', '2026-12-23')).toBe('user-c');
    });

    it('SHOULD put an any-member task in the unassigned row, also when done', () => {
      const result = week([familyTask('task-any', { assigneeIds: [] })], {
        marks: [markFixture({ doneById: 'user-b', dueDate: '2026-12-22', taskId: 'task-any' })],
      });

      expect(result.items.every((item) => item.rowUserId === null)).toBe(true);
      expect(result.items.find((item) => item.dueDate === '2026-12-22')?.mark?.doneById).toBe(
        'user-b',
      );
    });

    it('SHOULD use mark.turnUserId even after the owner changed', () => {
      const result = week([familyTask('task-s', { assigneeIds: ['user-b'] })], {
        marks: [markFixture({ dueDate: '2026-12-22', taskId: 'task-s', turnUserId: 'user-c' })],
      });

      expect(rowOn(result, 'task-s', '2026-12-22')).toBe('user-c');
      expect(rowOn(result, 'task-s', '2026-12-21')).toBe('user-b');
    });

    it('SHOULD keep the row of Y when X did it instead', () => {
      const result = week([familyTask('task-s', { assigneeIds: ['user-b'] })], {
        marks: [
          markFixture({
            doneById: 'user-a',
            dueDate: '2026-12-22',
            taskId: 'task-s',
            turnUserId: 'user-b',
          }),
        ],
      });

      expect(rowOn(result, 'task-s', '2026-12-22')).toBe('user-b');
    });
  });

  describe('former members', () => {
    const single = familyTask('task-s', { assigneeIds: ['user-b'] });

    it('SHOULD add a former member row only when a marked occurrence of the week stores them', () => {
      const none = week([single]);
      const some = week([single], {
        marks: [markFixture({ dueDate: '2026-12-22', taskId: 'task-s', turnUserId: 'user-gone' })],
      });

      expect(
        none.people.some((person) => person.kind === RoutineWeekPersonKind.FORMER_MEMBER),
      ).toBe(false);
      expect(
        some.people.filter((person) => person.kind === RoutineWeekPersonKind.FORMER_MEMBER),
      ).toEqual([{ kind: RoutineWeekPersonKind.FORMER_MEMBER, userId: 'user-gone' }]);
      expect(rowOn(some, 'task-s', '2026-12-22')).toBe('user-gone');
    });

    it('SHOULD list the viewer first, then the other members', () => {
      expect(week([]).people).toEqual([
        { kind: RoutineWeekPersonKind.VIEWER, userId: 'user-a' },
        { kind: RoutineWeekPersonKind.MEMBER, userId: 'user-b' },
        { kind: RoutineWeekPersonKind.MEMBER, userId: 'user-c' },
      ]);
    });

    it('SHOULD fall to the computed owner on a null turnUserId AND never create a row', () => {
      const result = week([single], {
        marks: [markFixture({ dueDate: '2026-12-22', taskId: 'task-s', turnUserId: null })],
      });

      expect(rowOn(result, 'task-s', '2026-12-22')).toBe('user-b');
      expect(result.people).toHaveLength(3);
    });

    it('SHOULD send an unmarked item whose owner is not a member to unassigned', () => {
      const result = week([familyTask('task-x', { assigneeIds: ['user-gone'] })]);

      expect(result.items.every((item) => item.rowUserId === null)).toBe(true);
      expect(result.people).toHaveLength(3);
    });
  });

  it('SHOULD list only marked occurrences of an archived task or routine, with no goal', () => {
    const archivedTask = familyTask('task-at', { archivedAt: new Date('2026-12-01T00:00:00Z') });
    const archivedRoutine = familyTask('task-ar', {
      routine: { ...familyTask('x').routine, archived: true },
    });
    const weeklyArchived = weeklyTask('task-aw', 2, {
      archivedAt: new Date('2026-12-01T00:00:00Z'),
    });
    const result = week([archivedTask, archivedRoutine, weeklyArchived], {
      marks: [
        markFixture({ dueDate: '2026-12-22', taskId: 'task-at' }),
        markFixture({ dueDate: '2026-12-24', taskId: 'task-ar' }),
        markFixture({ dueDate: '2026-12-22', taskId: 'task-aw' }),
      ],
    });

    expect(result.items.map((item) => `${item.task.id}|${item.dueDate}`)).toEqual([
      'task-at|2026-12-22',
      'task-aw|2026-12-22',
      'task-ar|2026-12-24',
    ]);
    expect(result.goals).toEqual([]);
  });

  describe('TIMES_PER_WEEK', () => {
    it('SHOULD give one goal with the done count AND one done item per DONE mark, no pending item', () => {
      const result = week([weeklyTask('task-w', 3, { assigneeIds: ['user-b'] })], {
        marks: [
          markFixture({ dueDate: '2026-12-22', taskId: 'task-w' }),
          markFixture({ dueDate: '2026-12-24', taskId: 'task-w' }),
          markFixture({
            dueDate: '2026-12-25',
            status: RoutineMarkStatus.SKIPPED,
            taskId: 'task-w',
          }),
        ],
      });

      expect(result.goals).toEqual([
        expect.objectContaining({ done: 2, rowUserId: 'user-b', target: 3 }),
      ]);
      expect(result.items.map((item) => item.dueDate)).toEqual(['2026-12-22', '2026-12-24']);
      expect(result.items[0]).toMatchObject({ week: { done: 2, target: 3 } });
    });

    it('SHOULD count a Sunday mark AND leave out a mark of the next Monday', () => {
      const result = week([weeklyTask('task-w', 3)], {
        marks: [
          markFixture({ dueDate: '2026-12-27', taskId: 'task-w' }),
          markFixture({ dueDate: '2026-12-28', taskId: 'task-w' }),
        ],
      });

      expect(result.items.map((item) => item.dueDate)).toEqual(['2026-12-27']);
      expect(result.goals[0].done).toBe(1);
    });

    it('SHOULD pick the goal owner: rotation turn of Monday, unassigned, viewer for personal', () => {
      const rotating = weeklyTask('task-r', 2, {
        assignmentMode: rotatingTask().assignmentMode,
        rotation: rotatingTask().rotation,
        startDate: '2026-12-14',
      });
      const anyone = weeklyTask('task-any', 2, { assigneeIds: ['user-b', 'user-c'] });
      const personal = personalTask('task-p', {
        frequency: weeklyTask('x', 1).frequency,
        startDate: '2026-12-01',
      });
      const result = week([rotating, anyone, personal]);
      const rows = Object.fromEntries(result.goals.map((goal) => [goal.task.id, goal.rowUserId]));

      expect(rows).toEqual({ 'task-any': null, 'task-p': VIEWER, 'task-r': 'user-a' });
    });

    it('SHOULD skip the goal of a task that ended before the week', () => {
      expect(week([weeklyTask('task-w', 2, { endDate: '2026-12-10' })]).goals).toEqual([]);
    });
  });

  it('SHOULD list only the own dates of a task that starts on Wednesday or ends on Thursday', () => {
    const starts = week([personalTask('task-s', { startDate: '2026-12-23' })]);
    const ends = week([personalTask('task-e', { endDate: '2026-12-24' })]);

    expect(starts.items.map((item) => item.dueDate)).toEqual([
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
    expect(ends.items.map((item) => item.dueDate)).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
    ]);
  });

  it('SHOULD keep a past ONCE task in its date, overdue', () => {
    const once = personalTask('task-o', {
      frequency: { kind: RoutineFrequencyKind.ONCE },
      startDate: '2026-12-21',
    });
    const result = week([once]);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      dueDate: '2026-12-21',
      state: OccurrenceStateValue.OVERDUE,
    });
  });

  it('SHOULD take canRequest and request from the same helpers as the day read', () => {
    const single = familyTask('task-s', { assigneeIds: [VIEWER] });
    const result = week([single]);
    const wednesday = result.items.find((item) => item.dueDate === '2026-12-24');

    expect(wednesday?.canRequest).toBe(true);
    expect(wednesday?.request).toBeNull();
  });

  it('SHOULD order the items by date, then time', () => {
    const result = week([personalTask('b'), personalTask('a')]);

    expect(result.items.slice(0, 2).map((item) => item.task.id)).toEqual(['a', 'b']);
    expect(result.items[2].dueDate).toBe('2026-12-22');
  });

  it('SHOULD pass showUnassigned through', () => {
    expect(week([], { showUnassigned: false }).showUnassigned).toBe(false);
  });
});
