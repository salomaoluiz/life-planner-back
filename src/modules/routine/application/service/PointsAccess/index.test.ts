import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  assertFamilyReadable,
  assertFamilyWritable,
  assertPointsEnabled,
  isFamilyArchived,
  normalizeText,
} from './index';

const owners = [
  { owner: OwnerType.USER, ownerId: 'u1' },
  { owner: OwnerType.FAMILY, ownerId: 'f1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'f-old' },
];
function settings(enabled: boolean): RoutinePointsSettingsEntity {
  return {
    enabled,
    enabledAt: null,
    enabledById: null,
    familyId: 'f1',
    goalPoints: null,
    goalReachedMonth: null,
    goalReward: null,
    goalUpdatedAt: null,
    goalUpdatedById: null,
  };
}

describe('PointsAccess', () => {
  it('SHOULD answer 404 FAMILY_NOT_FOUND for a family the caller is not in', () => {
    expect(() => assertFamilyReadable(owners, 'f1')).not.toThrow();
    expect(() => assertFamilyReadable(owners, 'f9')).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'FAMILY_NOT_FOUND' }) }),
    );
  });

  it('SHOULD refuse a write on an archived family AND read it', () => {
    expect(() => assertFamilyWritable(owners, 'f1')).not.toThrow();
    expect(() => assertFamilyWritable(owners, 'f-old')).toThrow(
      expect.objectContaining({ status: 422 }),
    );
    expect(() => assertFamilyReadable(owners, 'f-old')).not.toThrow();
    expect(isFamilyArchived(owners, 'f-old')).toBe(true);
    expect(isFamilyArchived(owners, 'f1')).toBe(false);
  });

  it('SHOULD refuse writes while points are off', () => {
    expect(() => assertPointsEnabled(settings(true))).not.toThrow();
    expect(() => assertPointsEnabled(settings(false))).toThrow(
      expect.objectContaining({ code: 'POINTS_DISABLED' }),
    );
  });

  it('SHOULD trim a note, drop a blank one AND refuse more than 200 characters', () => {
    expect(normalizeText('  hi ')).toBe('hi');
    expect(normalizeText('   ')).toBeNull();
    expect(normalizeText(undefined)).toBeNull();
    expect(() => normalizeText('x'.repeat(201))).toThrow(
      expect.objectContaining({ code: 'MESSAGE_TOO_LONG' }),
    );
  });
});
