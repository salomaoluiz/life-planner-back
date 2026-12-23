import { RoutineErrorCode, RoutineFrequencyKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  assertAssigneesForOwner,
  assertDates,
  assertWeight,
  maskToWeekdays,
  nameKey,
  normalizeName,
  weekdaysToMask,
} from './index';

const INTERVAL = RoutineFrequencyKind.INTERVAL;

describe('RoutineRules', () => {
  it('SHOULD trim a name AND fold accents and case for comparisons', () => {
    expect(normalizeName('  Casa ')).toBe('Casa');
    expect(nameKey(' Cozinha Ação ')).toBe('cozinha acao');
  });

  describe('assertDates', () => {
    it('SHOULD accept an open end AND an end on the start day', () => {
      expect(() => assertDates('2026-12-21', null, INTERVAL)).not.toThrow();
      expect(() => assertDates('2026-12-21', '2026-12-21', INTERVAL)).not.toThrow();
    });

    it.each([
      ['1999-12-31', null, INTERVAL],
      ['2101-01-01', null, INTERVAL],
      ['2026-12-21', '2026-12-20', INTERVAL],
      ['2026-12-21', '2026-12-22', RoutineFrequencyKind.ONCE],
    ])('SHOULD refuse %s / %s / %s with TASK_DATES_INVALID', (start, end, kind) => {
      expect(() => assertDates(start, end, kind)).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.TASK_DATES_INVALID }),
      );
    });
  });

  it('SHOULD round trip the weekday mask for all 7 days', () => {
    for (let day = 1; day <= 7; day += 1) {
      expect(weekdaysToMask([day])).toBe(1 << (day - 1));
      expect(maskToWeekdays(1 << (day - 1))).toEqual([day]);
    }

    expect(weekdaysToMask([1, 3, 5])).toBe(21);
    expect(maskToWeekdays(127)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  describe('assertAssigneesForOwner', () => {
    const base = { memberIds: ['u1', 'u2'], ownerUserId: 'u1' };

    it('SHOULD store none for a personal task (empty or only the owner)', () => {
      const personal = { ...base, ownerType: OwnerType.USER };

      expect(assertAssigneesForOwner({ ...personal, assigneeIds: [] })).toEqual([]);
      expect(assertAssigneesForOwner({ ...personal, assigneeIds: ['u1'] })).toEqual([]);
    });

    it('SHOULD refuse another user on a personal task', () => {
      expect(() =>
        assertAssigneesForOwner({ ...base, assigneeIds: ['u2'], ownerType: OwnerType.USER }),
      ).toThrow(expect.objectContaining({ code: RoutineErrorCode.ASSIGNEE_NOT_ALLOWED }));
    });

    it('SHOULD return the distinct members of a family task', () => {
      expect(
        assertAssigneesForOwner({
          ...base,
          assigneeIds: ['u1', 'u2'],
          ownerType: OwnerType.FAMILY,
        }),
      ).toEqual(['u1', 'u2']);
    });

    it('SHOULD refuse duplicates, non members and more than 20', () => {
      const family = { ...base, ownerType: OwnerType.FAMILY };

      expect(() => assertAssigneesForOwner({ ...family, assigneeIds: ['u1', 'u1'] })).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.ASSIGNEE_DUPLICATED }),
      );
      expect(() => assertAssigneesForOwner({ ...family, assigneeIds: ['u9'] })).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.ASSIGNEE_NOT_MEMBER }),
      );

      const many = Array.from({ length: 21 }, (_, index) => `m${index}`);

      expect(() =>
        assertAssigneesForOwner({ ...family, assigneeIds: many, memberIds: many }),
      ).toThrow(expect.objectContaining({ code: RoutineErrorCode.ASSIGNEE_NOT_MEMBER }));
    });
  });

  describe('assertWeight', () => {
    it.each([0, 6, 2.5, NaN, -1])(
      'SHOULD refuse %p as WEIGHT_INVALID (family AND personal)',
      (weight) => {
        for (const ownerType of [OwnerType.FAMILY, OwnerType.USER]) {
          expect(() => assertWeight({ ownerType, weight })).toThrow(
            expect.objectContaining({ code: RoutineErrorCode.WEIGHT_INVALID }),
          );
        }
      },
    );

    it.each([1, 2, 3, 4, 5])('SHOULD accept %p on a family task', (weight) => {
      expect(assertWeight({ ownerType: OwnerType.FAMILY, weight })).toBe(weight);
    });

    it('SHOULD accept the stored (or default) weight on a personal task AND refuse another', () => {
      expect(assertWeight({ ownerType: OwnerType.USER, weight: 2 })).toBe(2);
      expect(assertWeight({ current: 3, ownerType: OwnerType.USER, weight: 3 })).toBe(3);
      expect(() => assertWeight({ ownerType: OwnerType.USER, weight: 3 })).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.WEIGHT_NOT_ALLOWED }),
      );
      expect(() => assertWeight({ current: 2, ownerType: OwnerType.USER, weight: 4 })).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.WEIGHT_NOT_ALLOWED }),
      );
    });

    it('SHOULD return undefined when no weight is sent', () => {
      expect(assertWeight({ ownerType: OwnerType.USER, weight: undefined })).toBeUndefined();
    });
  });
});
