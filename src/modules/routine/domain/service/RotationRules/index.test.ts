import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineErrorCode, RoutineFrequencyKind, RoutineRotationUnit } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { afterMemberLeaves, anchorFor, assertValid, currentStart, shouldReanchor } from './index';

const FAMILY = ['a', 'b', 'c', 'd'];
const BASE = {
  familyMemberIds: FAMILY,
  frequencyKind: RoutineFrequencyKind.INTERVAL,
  hasAssignees: false,
  ownerType: OwnerType.FAMILY,
  rotation: { memberIds: ['a', 'b'], unit: RoutineRotationUnit.OCCURRENCE },
};

function codeOf(run: () => unknown): RoutineErrorCode | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof RoutineError ? error.code : undefined;
  }

  return undefined;
}
function rotationOf(overrides: Partial<RoutineRotation> = {}): RoutineRotation {
  return {
    anchorDate: '2026-12-21',
    anchorPosition: 0,
    memberIds: ['a', 'b', 'c'],
    unit: RoutineRotationUnit.OCCURRENCE,
    ...overrides,
  };
}

describe('RotationRules', () => {
  describe('assertValid', () => {
    it('SHOULD start with the first member by default', () => {
      expect(assertValid(BASE)).toEqual({ startPosition: 0 });
    });

    it('SHOULD answer the index of the start member', () => {
      const rotation = { ...BASE.rotation, startMemberId: 'b' };

      expect(assertValid({ ...BASE, rotation })).toEqual({ startPosition: 1 });
    });

    it.each([
      [RoutineErrorCode.ROTATION_NOT_ALLOWED, { ownerType: OwnerType.USER }],
      [RoutineErrorCode.ROTATION_NOT_ALLOWED, { frequencyKind: RoutineFrequencyKind.ONCE }],
      [RoutineErrorCode.ROTATION_WITH_ASSIGNEES, { hasAssignees: true }],
      [
        RoutineErrorCode.ROTATION_UNIT_INVALID,
        {
          frequencyKind: RoutineFrequencyKind.TIMES_PER_WEEK,
          rotation: { memberIds: ['a', 'b'], unit: RoutineRotationUnit.MONTH },
        },
      ],
      [
        RoutineErrorCode.ROTATION_MEMBERS_COUNT,
        { rotation: { memberIds: ['a'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        RoutineErrorCode.ROTATION_MEMBERS_COUNT,
        {
          rotation: {
            memberIds: Array.from({ length: 21 }, (_, index) => `m${index}`),
            unit: RoutineRotationUnit.WEEK,
          },
        },
      ],
      [
        RoutineErrorCode.ROTATION_MEMBER_DUPLICATED,
        { rotation: { memberIds: ['a', 'a'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        RoutineErrorCode.ROTATION_MEMBER_NOT_MEMBER,
        { rotation: { memberIds: ['a', 'z'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        RoutineErrorCode.ROTATION_START_INVALID,
        { rotation: { memberIds: ['a', 'b'], startMemberId: 'c', unit: RoutineRotationUnit.WEEK } },
      ],
    ])('SHOULD refuse with %s', (code, overrides) => {
      expect(codeOf(() => assertValid({ ...BASE, ...overrides }))).toBe(code);
    });

    it('SHOULD answer the personal and ONCE errors before the others', () => {
      const broken = { memberIds: ['a'], unit: RoutineRotationUnit.WEEK };

      expect(
        codeOf(() =>
          assertValid({ ...BASE, hasAssignees: true, ownerType: OwnerType.USER, rotation: broken }),
        ),
      ).toBe(RoutineErrorCode.ROTATION_NOT_ALLOWED);
      expect(codeOf(() => assertValid({ ...BASE, hasAssignees: true, rotation: broken }))).toBe(
        RoutineErrorCode.ROTATION_WITH_ASSIGNEES,
      );
    });
  });

  describe('anchorFor', () => {
    const task = taskFixture(); // Mon/Wed/Fri from Monday 2026-12-21

    it('SHOULD anchor on today when it is due', () => {
      expect(anchorFor({ clock: { today: '2026-12-23' }, startPosition: 1, task })).toEqual({
        anchorDate: '2026-12-23',
        anchorPosition: 1,
      });
    });

    it('SHOULD anchor on the next due day when today is not due', () => {
      expect(anchorFor({ clock: { today: '2026-12-24' }, startPosition: 0, task }).anchorDate).toBe(
        '2026-12-25',
      );
    });

    it('SHOULD anchor on the first due day of a future start', () => {
      expect(anchorFor({ clock: { today: '2026-12-01' }, startPosition: 0, task }).anchorDate).toBe(
        '2026-12-21',
      );
    });

    it('SHOULD anchor on the start date when nothing is due any more', () => {
      const ended = { ...task, endDate: '2026-12-25' };

      expect(
        anchorFor({ clock: { today: '2027-01-10' }, startPosition: 0, task: ended }).anchorDate,
      ).toBe('2026-12-21');
    });

    it('SHOULD anchor TIMES_PER_WEEK on max(startDate, today)', () => {
      const weekly = {
        ...task,
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK as const, timesPerWeek: 2 },
      };

      expect(
        anchorFor({ clock: { today: '2026-12-24' }, startPosition: 0, task: weekly }).anchorDate,
      ).toBe('2026-12-24');
    });
  });

  it('SHOULD re-anchor only when the rotation, the frequency or the start date changed', () => {
    const none = { frequencyChanged: false, rotationSent: false, startDateChanged: false };

    expect(shouldReanchor(none)).toBe(false);
    expect(shouldReanchor({ ...none, frequencyChanged: true })).toBe(true);
    expect(shouldReanchor({ ...none, rotationSent: true })).toBe(true);
    expect(shouldReanchor({ ...none, startDateChanged: true })).toBe(true);
  });

  describe('currentStart', () => {
    it('SHOULD keep the person of the date after a pure reorder', () => {
      const task = taskFixture({ rotation: rotationOf() });

      expect(currentStart(task, '2026-12-23')).toBe('b');
    });

    it('SHOULD look at the next due day when the date is not due under the old settings', () => {
      const task = taskFixture({ rotation: rotationOf() });

      expect(currentStart(task, '2026-12-24')).toBe('c');
    });

    it('SHOULD answer null without a rotation', () => {
      expect(currentStart(taskFixture(), '2026-12-23')).toBeNull();
    });
  });

  describe('afterMemberLeaves', () => {
    const clock = { today: '2026-12-23' }; // Wednesday: b has the turn (a on Monday)

    it('SHOULD hand the leaver turn to the next person in the order', () => {
      const task = taskFixture({ rotation: rotationOf() });

      expect(afterMemberLeaves({ clock, task, userId: 'b' })).toEqual({
        anchorDate: '2026-12-23',
        anchorPosition: 1,
        kind: 'ROTATION',
        memberIds: ['a', 'c'],
        startMemberId: 'c',
        unit: RoutineRotationUnit.OCCURRENCE,
      });
    });

    it('SHOULD wrap to the first member when the last one leaves with the turn', () => {
      const task = taskFixture({
        rotation: rotationOf({ anchorDate: '2026-12-23', anchorPosition: 2 }),
      });

      expect(afterMemberLeaves({ clock, task, userId: 'c' })).toMatchObject({
        anchorPosition: 0,
        memberIds: ['a', 'b'],
        startMemberId: 'a',
      });
    });

    it('SHOULD keep the person who has the turn when someone else leaves', () => {
      const task = taskFixture({ rotation: rotationOf() });

      expect(afterMemberLeaves({ clock, task, userId: 'a' })).toMatchObject({
        anchorPosition: 0,
        memberIds: ['b', 'c'],
        startMemberId: 'b',
      });
    });

    it('SHOULD turn a rotation of two into the single assignee', () => {
      const task = taskFixture({ rotation: rotationOf({ memberIds: ['a', 'b'] }) });

      expect(afterMemberLeaves({ clock, task, userId: 'a' })).toEqual({
        kind: 'SINGLE',
        userId: 'b',
      });
    });

    it('SHOULD leave a rotation without the user alone', () => {
      const task = taskFixture({ rotation: rotationOf() });

      expect(afterMemberLeaves({ clock, task, userId: 'z' })).toEqual({ kind: 'UNCHANGED' });
      expect(afterMemberLeaves({ clock, task: taskFixture(), userId: 'a' })).toEqual({
        kind: 'UNCHANGED',
      });
    });

    it('SHOULD answer NONE when nobody is left', () => {
      const task = taskFixture({ rotation: rotationOf({ memberIds: ['a'] }) });

      expect(afterMemberLeaves({ clock, task, userId: 'a' })).toEqual({ kind: 'NONE' });
    });

    it('SHOULD keep the anchor date and the stored holder for an ended task', () => {
      const task = taskFixture({
        endDate: '2026-12-25',
        rotation: rotationOf({ anchorPosition: 1 }),
      });
      const outcome = afterMemberLeaves({ clock: { today: '2027-02-01' }, task, userId: 'a' });

      expect(outcome).toMatchObject({
        anchorDate: '2026-12-21',
        anchorPosition: 0,
        memberIds: ['b', 'c'],
        startMemberId: 'b',
      });
    });
  });
});
