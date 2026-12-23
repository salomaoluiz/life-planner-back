import { RoutineAssignmentMode } from '@routine/domain/enum';

import { OWNER_CASES } from './fixtures';
import { computedOwnerOn, hasOwner, ownerKey, ownerOn } from './index';

describe('OccurrenceOwner', () => {
  describe('ownerOn', () => {
    it.each(OWNER_CASES)('SHOULD answer the owner of every date: $name', (ownerCase) => {
      const overrides = new Map(
        Object.entries(ownerCase.overrides).map(([date, userId]) => [
          ownerKey(ownerCase.task.id, date),
          { userId },
        ]),
      );

      for (const [date, expected] of Object.entries(ownerCase.expected)) {
        expect(ownerOn(ownerCase.task, ownerCase.rotation, overrides, date)).toBe(expected);
      }
    });
  });

  describe('computedOwnerOn', () => {
    it('SHOULD ignore overrides AND return null for a rotation task without a rotation', () => {
      const [rotationCase] = OWNER_CASES;

      expect(computedOwnerOn(rotationCase.task, rotationCase.rotation, '2026-12-23')).toBe('B');
      expect(computedOwnerOn(rotationCase.task, null, '2026-12-23')).toBeNull();
    });

    it('SHOULD return the computed owner when an override equals it', () => {
      const equal = OWNER_CASES.find((entry) => entry.name.includes('equal to the computed'));

      expect(equal).toBeDefined();
      expect(computedOwnerOn(equal!.task, equal!.rotation, '2026-12-23')).toBe('B');
    });
  });

  describe('hasOwner', () => {
    it('SHOULD be true for a rotation and a single assignee only', () => {
      const [rotationCase] = OWNER_CASES;
      const single = OWNER_CASES.find((entry) => entry.name === 'single assignee')!;
      const several = OWNER_CASES.find((entry) => entry.name.startsWith('two assignees'))!;

      expect(hasOwner(rotationCase.task, rotationCase.rotation)).toBe(true);
      expect(hasOwner({ ...rotationCase.task }, null)).toBe(false);
      expect(hasOwner(single.task, null)).toBe(true);
      expect(hasOwner(several.task, null)).toBe(false);
      expect(rotationCase.task.assignmentMode).toBe(RoutineAssignmentMode.ROTATION);
    });
  });
});
