import { TripGroupInfo, TripGroupType, TripLinkRefusal } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { canReadRow, canUnlinkRow, isOwnerLinkable, linkRefusal } from './index';

const actor = { userId: 'user-1' };
const personalTrip = { owner: OwnerType.USER, ownerId: 'user-1' };
const familyTrip = { owner: OwnerType.FAMILY, ownerId: 'fam-1' };

function group(overrides: Partial<TripGroupInfo> = {}): TripGroupInfo {
  return {
    bookingId: null,
    externallyLocked: false,
    groupId: 'g1',
    groupType: TripGroupType.SINGLE,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    stockPurchase: false,
    systemRow: false,
    tripId: null,
    ...overrides,
  };
}

describe('isOwnerLinkable (spec 144 section 4)', () => {
  it('SHOULD let a personal trip link only its owner own personal rows', () => {
    expect(isOwnerLinkable(personalTrip, actor, { owner: OwnerType.USER, ownerId: 'user-1' })).toBe(
      true,
    );
    expect(
      isOwnerLinkable(personalTrip, actor, { owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    ).toBe(false);
    expect(
      isOwnerLinkable(
        personalTrip,
        { userId: 'user-2' },
        { owner: OwnerType.USER, ownerId: 'user-1' },
      ),
    ).toBe(false);
  });

  it('SHOULD let a family trip link the family rows AND the acting user rows, never another member', () => {
    expect(isOwnerLinkable(familyTrip, actor, { owner: OwnerType.FAMILY, ownerId: 'fam-1' })).toBe(
      true,
    );
    expect(isOwnerLinkable(familyTrip, actor, { owner: OwnerType.USER, ownerId: 'user-1' })).toBe(
      true,
    );
    expect(isOwnerLinkable(familyTrip, actor, { owner: OwnerType.USER, ownerId: 'user-2' })).toBe(
      false,
    );
    expect(isOwnerLinkable(familyTrip, actor, { owner: OwnerType.FAMILY, ownerId: 'fam-2' })).toBe(
      false,
    );
  });
});

describe('linkRefusal (spec 144 rule 5)', () => {
  it('SHOULD accept a plain row of an allowed owner', () => {
    expect(linkRefusal(personalTrip, actor, group())).toBeNull();
  });

  it.each([
    [{ tripId: 'other' }, TripLinkRefusal.ALREADY_IN_TRIP],
    [{ stockPurchase: true }, TripLinkRefusal.STOCK_PURCHASE],
    [{ externallyLocked: true }, TripLinkRefusal.EXTERNALLY_LOCKED],
    [{ systemRow: true }, TripLinkRefusal.SYSTEM_ROW],
    [{ owner: OwnerType.USER, ownerId: 'user-2' }, TripLinkRefusal.OWNER_NOT_ALLOWED],
  ])('SHOULD refuse %j as %s', (overrides, reason) => {
    expect(linkRefusal(familyTrip, actor, group(overrides))).toBe(reason);
  });
});

describe('canUnlinkRow / canReadRow', () => {
  it('SHOULD let any member unlink a family row AND only the owner a personal one', () => {
    expect(canUnlinkRow(actor, { owner: OwnerType.FAMILY, ownerId: 'fam-1' })).toBe(true);
    expect(canUnlinkRow(actor, { owner: OwnerType.USER, ownerId: 'user-1' })).toBe(true);
    expect(canUnlinkRow(actor, { owner: OwnerType.USER, ownerId: 'user-2' })).toBe(false);
  });

  it('SHOULD read a personal row only for its owner AND a family row for its members', () => {
    const readable = [{ owner: OwnerType.FAMILY, ownerId: 'fam-1' }];

    expect(canReadRow(actor, readable, { owner: OwnerType.USER, ownerId: 'user-1' })).toBe(true);
    expect(canReadRow(actor, readable, { owner: OwnerType.USER, ownerId: 'user-2' })).toBe(false);
    expect(canReadRow(actor, readable, { owner: OwnerType.FAMILY, ownerId: 'fam-1' })).toBe(true);
    expect(canReadRow(actor, readable, { owner: OwnerType.FAMILY, ownerId: 'fam-2' })).toBe(false);
  });
});
