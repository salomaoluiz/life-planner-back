import { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { TripExpenseService } from '@api/travel/v1/trip-expense.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { FindTripLinkCandidatesUseCase } from '@finance/application/use-case/FindTripLinkCandidatesUseCase';
import { FindTripRowsUseCase } from '@finance/application/use-case/FindTripRowsUseCase';
import { LinkRowsToTripUseCase } from '@finance/application/use-case/LinkRowsToTripUseCase';
import { UnlinkRowsFromTripUseCase } from '@finance/application/use-case/UnlinkRowsFromTripUseCase';
import { TripGroupType, TripUnlinkScope } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

const spies = {
  assert: jest.fn(),
  candidates: jest.fn(),
  families: jest.fn(),
  link: jest.fn(),
  rows: jest.fn(),
  unlink: jest.fn(),
};
const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: false, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const trip = tripFixture({
  endDate: '2027-03-20',
  id: 'trip-1',
  owner: OwnerType.FAMILY,
  ownerId: 'fam-1',
  startDate: '2027-03-01',
  travelers: [
    { formerMember: false, id: 'a', kind: 'MEMBER' as never, name: 'Ana', userId: 'user-2' },
    { formerMember: false, id: 'b', kind: 'GUEST' as never, name: 'Guest', userId: null },
  ],
});
const ref = {
  endDate: '2027-03-20',
  id: 'trip-1',
  owner: 'FAMILY',
  ownerId: 'fam-1',
  startDate: '2027-03-01',
};
let setup: TripExpenseService;

function provide(token: Type, execute: jest.Mock) {
  return { provide: token, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.assert.mockResolvedValue(trip);

  const module = await Test.createTestingModule({
    providers: [
      TripExpenseService,
      provide(AssertTripLinkableUseCase, spies.assert),
      provide(FindTripRowsUseCase, spies.rows),
      provide(FindTripLinkCandidatesUseCase, spies.candidates),
      provide(LinkRowsToTripUseCase, spies.link),
      provide(UnlinkRowsFromTripUseCase, spies.unlink),
      provide(GetUserFamilyAccessUseCase, spies.families),
    ],
  }).compile();

  setup = module.get(TripExpenseService);
});

describe('TripExpenseService (spec 144)', () => {
  it('SHOULD read the expenses of a readable trip AND name the payer of a personal row', async () => {
    spies.rows.mockResolvedValue({
      categories: [{ color: '#112233', icon: 'cart', id: 'cat-1', name: 'Food' }],
      count: 2,
      items: [
        {
          canOpen: true,
          canRemove: true,
          categoryId: 'cat-1',
          outsideTotal: true,
          projected: true,
        },
        {
          canOpen: false,
          canRemove: false,
          categoryId: 'cat-1',
          payerUserId: 'user-2',
          personal: true,
        },
        {
          canOpen: false,
          canRemove: false,
          categoryId: 'cat-1',
          payerUserId: 'user-9',
          personal: true,
        },
      ],
      nextCursor: null,
      totals: [{ currency: 'BRL', planned: 0, spent: 10 }],
    });

    const result = await setup.expenses('user-1', 'trip-1', { cursor: 'c', today: '2027-03-05' });

    expect(spies.assert).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'trip-1' });
    expect(spies.rows).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      cursor: 'c',
      today: '2027-03-05',
      trip: ref,
    });
    expect(result.items[0]).toMatchObject({ outsideTotal: true, projected: true });
    expect(result.items[1]).toMatchObject({ payer: { id: 'user-2', name: 'Ana' } });
    expect(result.items[2]).toMatchObject({ payer: { id: 'user-9', name: '' } });
    expect(result.lookups.categories).toHaveLength(1);
    expect(result.count).toBe(2);
  });

  it('SHOULD use the UTC day WHEN the client sends none', async () => {
    spies.rows.mockResolvedValue({
      categories: [],
      count: 0,
      items: [],
      nextCursor: null,
      totals: [],
    });

    await setup.expenses('user-1', 'trip-1', {});

    expect(spies.rows).toHaveBeenCalledWith(
      expect.objectContaining({ today: new Date().toISOString().slice(0, 10) }),
    );
  });

  it('SHOULD list the candidates without the owner of the rows', async () => {
    spies.candidates.mockResolvedValue({
      items: [
        {
          currency: 'BRL',
          date: '2027-02-01',
          description: 'Flights',
          frequency: { interval: 1, unit: 'MONTH' },
          groupId: 'p1',
          groupType: TripGroupType.INSTALLMENT_PLAN,
          installmentCount: 10,
          owner: OwnerType.USER,
          ownerId: 'user-1',
          projected: true,
          sourceName: 'Visa',
          value: 138000,
        },
        {
          currency: 'BRL',
          date: '2027-02-02',
          description: 'Taxi',
          groupId: 'g2',
          groupType: TripGroupType.SINGLE,
          owner: OwnerType.USER,
          ownerId: 'user-1',
          value: 900,
        },
      ],
      nextCursor: 'x',
    });

    const result = await setup.candidates('user-1', 'trip-1', { source: 'ALL' });

    expect(result.nextCursor).toBe('x');
    expect(result.items[0]).toEqual({
      currency: 'BRL',
      date: '2027-02-01',
      description: 'Flights',
      frequency: { interval: 1, unit: 'MONTH' },
      groupId: 'p1',
      groupType: 'INSTALLMENT_PLAN',
      installmentCount: 10,
      projected: true,
      sourceName: 'Visa',
      value: 138000,
    });
    expect(result.items[1]).not.toHaveProperty('owner');
    expect(spies.candidates).toHaveBeenCalledWith(
      expect.objectContaining({ accessibleOwners: owners, actorUserId: 'user-1', trip: ref }),
    );
  });

  it('SHOULD link the groups AFTER checking the trip is writable', async () => {
    spies.link.mockResolvedValue({ linked: 11 });
    const items = [{ groupId: 'p1', groupType: TripGroupType.INSTALLMENT_PLAN }];

    await expect(setup.link('user-1', 'trip-1', items)).resolves.toEqual({ linked: 11 });
    expect(spies.assert).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: 'trip-1',
      write: true,
    });
    expect(spies.link).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      items,
      trip: ref,
    });
  });

  it('SHOULD unlink a row with its scope AFTER checking the trip is writable', async () => {
    await setup.unlink('user-1', 'trip-1', 'row-1', TripUnlinkScope.THIS_AND_NEXT);

    expect(spies.assert).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: 'trip-1',
      write: true,
    });
    expect(spies.unlink).toHaveBeenCalledWith({
      accessibleOwners: owners,
      actorUserId: 'user-1',
      rowId: 'row-1',
      scope: 'THIS_AND_NEXT',
      trip: ref,
    });
  });

  it('SHOULD not touch the rows WHEN the trip cannot be read', async () => {
    spies.assert.mockRejectedValue(new Error('404'));

    await expect(setup.expenses('user-1', 'x', {})).rejects.toThrow('404');
    expect(spies.rows).not.toHaveBeenCalled();
  });
});
