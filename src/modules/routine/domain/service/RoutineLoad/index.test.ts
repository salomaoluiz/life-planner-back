import {
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
} from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import * as schedule from '@routine/domain/service/RoutineSchedule';

import { ROUTINE_LOAD_FIXTURES } from './fixtures';
import {
  balance,
  doneLoads,
  loadsForWeek,
  LoadTask,
  suggestMoves,
  weekPhase,
  weekRangeOf,
} from './index';

function fixture(name: string) {
  const found = ROUTINE_LOAD_FIXTURES.find((item) => item.name === name);

  if (!found) {
    throw new Error(`Unknown fixture ${name}`);
  }

  return found;
}

describe('RoutineLoad', () => {
  describe('shared fixtures', () => {
    it.each(ROUTINE_LOAD_FIXTURES.map((item) => [item.name]))(
      'SHOULD match the expected numbers of %s',
      (name) => {
        const { expected, input } = fixture(name);
        const { members } = loadsForWeek(input);
        const planned = input.memberIds.map((id) => members.get(id)?.planned ?? 0);
        const result = balance(planned);
        const suggestions = suggestMoves({ ...input, loads: members });

        expect(
          Object.fromEntries(input.memberIds.map((id) => [id, members.get(id)?.planned])),
        ).toEqual(expected.planned);
        expect(loadsForWeek(input).unassigned.planned).toBe(expected.unassigned);
        expect(result.spread).toBe(expected.spread);
        expect(result.balanced).toBe(expected.balanced);
        expect(
          suggestions.map(({ spreadAfter, taskId, toUserId }) => ({
            spreadAfter,
            taskId,
            toUserId,
          })),
        ).toEqual(expected.suggestions);
      },
    );

    it('SHOULD give the artifact week the mean 11.33 AND the tolerance 2.27', () => {
      const { input } = fixture('ARTIFACT_WEEK');
      const { members } = loadsForWeek(input);
      const result = balance(input.memberIds.map((id) => members.get(id)?.planned ?? 0));

      expect(result.mean.toFixed(2)).toBe('11.33');
      expect(result.tolerance.toFixed(2)).toBe('2.27');
      expect(result.balanced).toBe(false);
    });
  });

  describe('loadsForWeek', () => {
    it('SHOULD list a member without tasks with zero AND mark rotation turns as ROTATION', () => {
      const { members } = loadsForWeek(fixture('EMPTY_MEMBER').input);
      const rotation = loadsForWeek(fixture('ROTATION_OCCURRENCE').input).members.get('user-a');

      expect(members.get('user-b')).toEqual({ planned: 0, tasks: [] });
      expect(rotation?.tasks).toEqual([
        expect.objectContaining({ occurrences: 3, points: 3, via: 'ROTATION' }),
      ]);
    });

    it('SHOULD give a rotation TIMES_PER_WEEK task to the turn of each week', () => {
      const { input } = fixture('TIMES_PER_WEEK_ROTATION');
      const next = loadsForWeek({ ...input, week: weekRangeOf('2026-12-28') }).members;

      expect(next.get('user-a')?.planned).toBe(0);
      expect(next.get('user-b')?.planned).toBe(6);
    });

    it('SHOULD count a TIMES_PER_WEEK task only when its window overlaps the week (rotation AND assignees)', () => {
      const { input } = fixture('TIMES_PER_WEEK_ROTATION');
      const [task] = input.tasks;
      function planned(patch: Partial<LoadTask>, mode = task.assignmentMode): number {
        return (
          loadsForWeek({
            ...input,
            tasks: [{ ...task, assignmentMode: mode, ...patch }],
          }).members.get('user-a')?.planned ?? 0
        );
      }
      const midWeek = addDays(input.week.from, 2);

      expect(planned({ endDate: midWeek, startDate: midWeek })).toBe(planned({}));
      expect(planned({ startDate: addDays(input.week.to, 1) })).toBe(0);
      expect(planned({ endDate: addDays(input.week.from, -1) })).toBe(0);
      expect(planned({ endDate: addDays(input.week.to, 3) })).toBe(planned({ endDate: null }));
      expect(
        planned({ startDate: addDays(input.week.to, 1) }, RoutineAssignmentMode.ASSIGNEES),
      ).toBe(0);
    });

    it('SHOULD treat a task whose assignee left the family AND a two-assignee task as unassigned', () => {
      const { input } = fixture('EMPTY_MEMBER');
      const tasks: LoadTask[] = [
        { ...input.tasks[0], assigneeIds: ['user-gone'] },
        { ...input.tasks[1], assigneeIds: ['user-a', 'user-b'] },
        { ...input.tasks[1], assigneeIds: [], id: 'nobody' },
      ];
      const { members, unassigned } = loadsForWeek({ ...input, tasks });

      expect(members.get('user-a')?.planned).toBe(0);
      expect(unassigned.planned).toBe(9);
      expect(unassigned.tasks.map((item) => item.assigneeIds)).toEqual([
        ['user-gone'],
        ['user-a', 'user-b'],
        [],
      ]);
    });

    it('SHOULD skip a rotation turn that belongs to someone who is not a member', () => {
      const { input } = fixture('ROTATION_OCCURRENCE');
      const { members, unassigned } = loadsForWeek({ ...input, memberIds: ['user-a'] });

      expect(members.get('user-a')?.planned).toBe(3);
      expect(unassigned.planned).toBe(0);
    });

    it('SHOULD ignore a rotation task without a rotation row by treating it as assignees', () => {
      const { input } = fixture('EMPTY_MEMBER');
      const tasks: LoadTask[] = [
        { ...input.tasks[0], assignmentMode: RoutineAssignmentMode.ROTATION, rotation: null },
      ];

      expect(loadsForWeek({ ...input, tasks }).members.get('user-a')?.planned).toBe(3);
    });

    it('SHOULD ask the schedule for the due dates once per task, never per day', () => {
      const spy = jest.spyOn(schedule, 'dueDatesBetween');
      const { input } = fixture('ARTIFACT_WEEK');

      loadsForWeek(input);

      const calls = spy.mock.calls.length;
      const dated = input.tasks.filter(
        (item) => item.frequency.kind !== RoutineFrequencyKind.TIMES_PER_WEEK,
      );

      expect(calls).toBe(dated.length);
      spy.mockRestore();
    });
  });

  describe('suggestMoves', () => {
    it('SHOULD return nothing for a balanced week, one member, or a move that cannot lower the spread', () => {
      expect(
        suggestMoves({
          ...fixture('ARCHIVED_EXCLUDED').input,
          loads: loadsForWeek(fixture('ARCHIVED_EXCLUDED').input).members,
        }),
      ).toEqual([]);
      expect(
        suggestMoves({
          ...fixture('MID_WEEK_START').input,
          loads: loadsForWeek(fixture('MID_WEEK_START').input).members,
        }),
      ).toEqual([]);
    });

    it('SHOULD never suggest a rotation task, a two-assignee task or a task without occurrences', () => {
      const { input } = fixture('ARTIFACT_WEEK');
      const ids = suggestMoves({ ...input, limit: 20, loads: loadsForWeek(input).members }).map(
        (item) => item.taskId,
      );

      expect(ids).not.toContain('walk');
      expect(ids.some((id) => ['a', 'b', 'c'].includes(id))).toBe(false);
    });

    it('SHOULD treat a member without a load row as zero', () => {
      const { input } = fixture('ARTIFACT_WEEK');
      const loads = loadsForWeek(input).members;
      const [first] = input.memberIds;

      loads.delete(first);

      expect(() => suggestMoves({ ...input, loads })).not.toThrow();
      expect(suggestMoves({ ...input, loads, memberIds: ['ghost', ...input.memberIds] })).toEqual(
        expect.any(Array),
      );
    });

    it('SHOULD honour the limit', () => {
      const { input } = fixture('ARTIFACT_WEEK');
      const loads = loadsForWeek(input).members;

      expect(suggestMoves({ ...input, limit: 1, loads })).toHaveLength(1);
      expect(suggestMoves({ ...input, loads })).toHaveLength(3);
    });
  });

  describe('balance', () => {
    it('SHOULD keep a tolerance of at least 2 AND call fewer than 2 members balanced', () => {
      expect(balance([5, 5, 5])).toEqual({ balanced: true, mean: 5, spread: 0, tolerance: 2 });
      expect(balance([8]).balanced).toBe(true);
      expect(balance([10, 0]).balanced).toBe(false);
      expect(balance([]).mean).toBe(0);
    });

    it('SHOULD use 20% of the mean when it is above 2', () => {
      expect(balance([20, 10]).tolerance).toBe(3);
      expect(balance([20, 17]).balanced).toBe(true);
      expect(balance([20, 16]).balanced).toBe(false);
    });
  });

  describe('doneLoads', () => {
    it('SHOULD sum weight x marks AND drop a null or non-member doer', () => {
      const done = doneLoads(
        [
          { doneById: 'user-a', marks: 2, weight: 3 },
          { doneById: 'user-a', marks: 1, weight: 1 },
          { doneById: null, marks: 5, weight: 5 },
          { doneById: 'user-gone', marks: 1, weight: 4 },
        ],
        ['user-a', 'user-b'],
      );

      expect(done.get('user-a')).toBe(7);
      expect(done.get('user-b')).toBe(0);
      expect(done.has('user-gone')).toBe(false);
    });
  });

  describe('weekPhase / weekRangeOf', () => {
    const week = weekRangeOf('2026-12-21');

    it('SHOULD cover Monday to Sunday', () => {
      expect(week).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    });

    it.each([
      ['2026-12-27', 'CURRENT'],
      ['2026-12-21', 'CURRENT'],
      ['2026-12-28', 'PAST'],
      ['2026-12-20', 'FUTURE'],
    ])('SHOULD say today %s is %s', (today, phase) => {
      expect(weekPhase(week, today)).toBe(phase);
    });
  });

  it('SHOULD keep the rotation unit constants importable for the fixtures', () => {
    expect(RoutineRotationUnit.WEEK).toBe('WEEK');
  });
});
