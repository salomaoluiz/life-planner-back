import {
  RoutineGroupInfo,
  RoutineGroupType,
  RoutineLinkRefusal,
} from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { canOpenRow, canUnlinkRow, hasHappened, isOwnerLinkable, linkRefusal } from './index';

const me = { userId: 'u1' };
const personalRoutine = { owner: OwnerType.USER, ownerId: 'u1' };
const familyRoutine = { owner: OwnerType.FAMILY, ownerId: 'f1' };

function group(overrides: Partial<RoutineGroupInfo> = {}): RoutineGroupInfo {
  return {
    externallyLocked: false,
    groupId: 'g1',
    groupType: RoutineGroupType.SINGLE,
    owner: OwnerType.USER,
    ownerId: 'u1',
    routineId: null,
    stockPurchase: false,
    systemRow: false,
    transfer: false,
    ...overrides,
  };
}

describe('isOwnerLinkable', () => {
  it.each([
    ['personal routine, own row', personalRoutine, OwnerType.USER, 'u1', true],
    ['personal routine, family row', personalRoutine, OwnerType.FAMILY, 'f1', false],
    ['personal routine, another user row', personalRoutine, OwnerType.USER, 'u2', false],
    ['family routine, family row', familyRoutine, OwnerType.FAMILY, 'f1', true],
    ['family routine, other family row', familyRoutine, OwnerType.FAMILY, 'f2', false],
    ['family routine, own personal row', familyRoutine, OwnerType.USER, 'u1', true],
    ['family routine, another member personal row', familyRoutine, OwnerType.USER, 'u2', false],
  ])('SHOULD answer for %s', (_name, routine, owner, ownerId, expected) => {
    expect(isOwnerLinkable(routine, me, { owner, ownerId })).toBe(expected);
  });

  it('SHOULD refuse a personal routine of someone else even for the row owner', () => {
    expect(
      isOwnerLinkable({ owner: OwnerType.USER, ownerId: 'u2' }, me, {
        owner: OwnerType.USER,
        ownerId: 'u2',
      }),
    ).toBe(false);
  });
});

describe('linkRefusal', () => {
  it('SHOULD allow a group linkable by owner', () => {
    expect(linkRefusal(personalRoutine, me, group())).toBeNull();
  });

  it('SHOULD allow a group already linked to another routine (it moves)', () => {
    expect(
      linkRefusal(personalRoutine, me, group({ routineId: 'r9', routineName: 'Other' })),
    ).toBeNull();
  });

  it.each([
    ['systemRow', RoutineLinkRefusal.SYSTEM_ROW],
    ['transfer', RoutineLinkRefusal.TRANSFER],
    ['stockPurchase', RoutineLinkRefusal.STOCK_PURCHASE],
    ['externallyLocked', RoutineLinkRefusal.EXTERNALLY_LOCKED],
  ] as const)('SHOULD refuse %s', (flag, reason) => {
    expect(linkRefusal(personalRoutine, me, group({ [flag]: true }))).toBe(reason);
  });

  it('SHOULD refuse a row of an owner that is not allowed', () => {
    expect(
      linkRefusal(personalRoutine, me, group({ owner: OwnerType.FAMILY, ownerId: 'f1' })),
    ).toBe(RoutineLinkRefusal.OWNER_NOT_ALLOWED);
  });

  it('SHOULD answer the first reason in the documented order', () => {
    expect(linkRefusal(personalRoutine, me, group({ systemRow: true, transfer: true }))).toBe(
      RoutineLinkRefusal.SYSTEM_ROW,
    );
    expect(linkRefusal(personalRoutine, me, group({ stockPurchase: true, transfer: true }))).toBe(
      RoutineLinkRefusal.TRANSFER,
    );
    expect(
      linkRefusal(
        personalRoutine,
        me,
        group({
          externallyLocked: true,
          owner: OwnerType.USER,
          ownerId: 'u2',
          stockPurchase: true,
        }),
      ),
    ).toBe(RoutineLinkRefusal.STOCK_PURCHASE);
    expect(linkRefusal(personalRoutine, me, group({ externallyLocked: true, ownerId: 'u2' }))).toBe(
      RoutineLinkRefusal.EXTERNALLY_LOCKED,
    );
  });
});

describe('canUnlinkRow', () => {
  it.each([
    [OwnerType.FAMILY, 'f1', true],
    [OwnerType.USER, 'u1', true],
    [OwnerType.USER, 'u2', false],
  ])('SHOULD answer %s %s', (owner, ownerId, expected) => {
    expect(canUnlinkRow(me, { owner, ownerId })).toBe(expected);
  });
});

describe('canOpenRow', () => {
  const readable = [
    { owner: OwnerType.USER, ownerId: 'u1' },
    { owner: OwnerType.FAMILY, ownerId: 'f1' },
  ];

  it.each([
    [OwnerType.FAMILY, 'f1', true],
    [OwnerType.FAMILY, 'f2', false],
    [OwnerType.USER, 'u1', true],
    [OwnerType.USER, 'u2', false],
  ])('SHOULD answer %s %s', (owner, ownerId, expected) => {
    expect(canOpenRow(me, readable, { owner, ownerId })).toBe(expected);
  });
});

describe('hasHappened (spec 187 FR 14)', () => {
  const base = {
    date: '2026-12-03',
    isCardRow: false,
    paid: true,
    projected: false,
    today: '2026-12-25',
  };

  it.each([
    ['paid account row in the past', base, true],
    ['unpaid account row of yesterday', { ...base, date: '2026-12-24', paid: false }, false],
    ['card row not projected', { ...base, isCardRow: true, paid: false }, true],
    ['projected card row', { ...base, isCardRow: true, projected: true }, false],
    ['row after today', { ...base, date: '2026-12-26' }, false],
  ])('SHOULD answer for %s', (_name, row, expected) => {
    expect(hasHappened(row)).toBe(expected);
  });
});

describe('a series a routine task drives (spec 188)', () => {
  it('SHOULD refuse to link it with MANAGED_BY_ROUTINE AND keep the other reasons first', () => {
    const group = {
      externallyLocked: false,
      groupId: 'series-1',
      groupType: RoutineGroupType.RECURRENCE,
      managed: true,
      owner: OwnerType.USER,
      ownerId: 'user-1',
      routineId: null,
      stockPurchase: false,
      systemRow: false,
      transfer: false,
    };
    const routine = { owner: OwnerType.USER, ownerId: 'user-1' };

    expect(linkRefusal(routine, { userId: 'user-1' }, group)).toBe(
      RoutineLinkRefusal.MANAGED_BY_ROUTINE,
    );
    expect(linkRefusal(routine, { userId: 'user-1' }, { ...group, managed: false })).toBeNull();
    expect(linkRefusal(routine, { userId: 'user-1' }, { ...group, transfer: true })).toBe(
      RoutineLinkRefusal.TRANSFER,
    );
  });
});
