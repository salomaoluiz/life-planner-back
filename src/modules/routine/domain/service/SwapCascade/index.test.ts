import { rotationOf } from '@routine/domain/entity/mocks/routine.fixture';
import {
  dailyTaskFixture,
  overrideFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
} from '@routine/domain/enum';

import { overrideStillValid, ownershipChanged } from './index';

const TODAY = '2026-12-23';
const single = dailyTaskFixture('task-1', 'user-1');
const rotating = {
  ...dailyTaskFixture('task-1', 'user-1', { assigneeIds: [] }),
  assignmentMode: RoutineAssignmentMode.ROTATION,
  rotation: rotationOf(['a', 'b', 'c']),
};

describe('SwapCascade', () => {
  describe('ownershipChanged', () => {
    it('SHOULD be false for the same task AND for edits that keep who owns what', () => {
      expect(ownershipChanged(single, { ...single, endDate: '2027-01-30' }, TODAY)).toBe(false);
      expect(ownershipChanged(rotating, { ...rotating }, TODAY)).toBe(false);
    });

    it('SHOULD be true when the assignees, the mode, the frequency or the start date change', () => {
      expect(ownershipChanged(single, { ...single, assigneeIds: ['user-2'] }, TODAY)).toBe(true);
      expect(
        ownershipChanged(single, { ...single, assigneeIds: ['user-1', 'user-2'] }, TODAY),
      ).toBe(true);
      expect(ownershipChanged(single, rotating, TODAY)).toBe(true);
      expect(ownershipChanged(single, { ...single, startDate: '2026-12-02' }, TODAY)).toBe(true);
      expect(
        ownershipChanged(
          single,
          {
            ...single,
            frequency: {
              interval: 2,
              kind: RoutineFrequencyKind.INTERVAL,
              unit: RecurrenceUnit.DAY,
            },
          },
          TODAY,
        ),
      ).toBe(true);
    });

    it('SHOULD ignore the order of the same assignees', () => {
      const two = { ...single, assigneeIds: ['user-1', 'user-2'] };

      expect(ownershipChanged(two, { ...two, assigneeIds: ['user-2', 'user-1'] }, TODAY)).toBe(
        false,
      );
    });

    it('SHOULD be true when the rotation unit, members or order change', () => {
      expect(
        ownershipChanged(
          rotating,
          {
            ...rotating,
            rotation: { ...rotationOf(['a', 'b', 'c']), unit: RoutineRotationUnit.WEEK },
          },
          TODAY,
        ),
      ).toBe(true);
      expect(
        ownershipChanged(rotating, { ...rotating, rotation: rotationOf(['a', 'b']) }, TODAY),
      ).toBe(true);
      expect(
        ownershipChanged(rotating, { ...rotating, rotation: rotationOf(['b', 'a', 'c']) }, TODAY),
      ).toBe(true);
    });

    it('SHOULD be true when the start member changes the turns, false when a re-anchor keeps them', () => {
      const shifted = {
        ...rotating,
        rotation: { ...rotationOf(['a', 'b', 'c']), anchorPosition: 1 },
      };
      // Same turns from a later anchor: 2026-12-22 at position 1 is the same as 2026-12-21 at position 0.
      const reanchored = {
        ...rotating,
        rotation: { ...rotationOf(['a', 'b', 'c']), anchorDate: '2026-12-22', anchorPosition: 1 },
      };

      expect(ownershipChanged(rotating, shifted, TODAY)).toBe(true);
      expect(ownershipChanged(rotating, reanchored, TODAY)).toBe(false);
    });
  });

  describe('overrideStillValid', () => {
    const override = overrideFixture({ dueDate: '2026-12-25', userId: 'user-2' });

    it('SHOULD keep an override on a due date of a task with an owner and a member user', () => {
      expect(overrideStillValid(single, override, ['user-1', 'user-2'])).toBe(true);
    });

    it('SHOULD drop it when the date is no longer due, the user left, the task has no owner or is TIMES_PER_WEEK', () => {
      expect(overrideStillValid({ ...single, endDate: '2026-12-24' }, override, ['user-2'])).toBe(
        false,
      );
      expect(overrideStillValid(single, override, ['user-1'])).toBe(false);
      expect(
        overrideStillValid({ ...single, assigneeIds: ['user-1', 'user-3'] }, override, ['user-2']),
      ).toBe(false);
      expect(
        overrideStillValid(
          { ...single, frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 } },
          override,
          ['user-2'],
        ),
      ).toBe(false);
    });
  });
});
