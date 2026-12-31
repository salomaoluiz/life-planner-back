import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { formerKeyOf, resolveScope } from './index';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'me' },
  { owner: OwnerType.FAMILY, ownerId: 'f1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'f-old' },
];

describe('resolveScope', () => {
  it('SHOULD give the personal owner plus the active families for ALL', () => {
    const scope = resolveScope({ accessibleOwners, ownerId: 'ALL', userId: 'me' });

    expect(scope.owners.map((owner) => owner.ownerId)).toEqual(['me', 'f1']);
    expect(scope).toMatchObject({ familyIds: ['f1'], personal: true });
  });

  it('SHOULD give only the personal owner for PERSONAL AND for the viewer id', () => {
    for (const ownerId of ['PERSONAL', 'me']) {
      const scope = resolveScope({ accessibleOwners, ownerId, userId: 'me' });

      expect(scope).toMatchObject({ familyIds: [], personal: true });
      expect(scope.owners).toHaveLength(1);
    }
  });

  it('SHOULD give one family for its id', () => {
    expect(resolveScope({ accessibleOwners, ownerId: 'f1', userId: 'me' })).toMatchObject({
      familyIds: ['f1'],
      personal: false,
    });
  });

  it('SHOULD answer 404 for another family AND for an archived one chosen explicitly', () => {
    expect(() => resolveScope({ accessibleOwners, ownerId: 'other', userId: 'me' })).toThrow(
      NotFoundException,
    );
    expect(() => resolveScope({ accessibleOwners, ownerId: 'f-old', userId: 'me' })).toThrow(
      NotFoundException,
    );
  });
});

describe('formerKeyOf', () => {
  it('SHOULD be stable, never contain the id AND group deleted accounts', () => {
    expect(formerKeyOf('user-1')).toBe(formerKeyOf('user-1'));
    expect(formerKeyOf('user-1')).toMatch(/^fm-[0-9a-f]{10}$/);
    expect(formerKeyOf('user-1')).not.toBe(formerKeyOf('user-2'));
    expect(formerKeyOf(null)).toBe('fm-deleted');
  });
});
