import { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AttachmentFilesService } from '@api/travel/v1/attachment-files.service';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { TripService } from '@api/travel/v1/trip.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { CountTripRowsUseCase } from '@finance/application/use-case/CountTripRowsUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { CreateTripUseCase } from '@travel/application/use-case/CreateTripUseCase';
import { DeleteTripUseCase } from '@travel/application/use-case/DeleteTripUseCase';
import { GetActiveTravelModeTripsUseCase } from '@travel/application/use-case/GetActiveTravelModeTripsUseCase';
import { GetGuestSuggestionsUseCase } from '@travel/application/use-case/GetGuestSuggestionsUseCase';
import { GetTripByIdUseCase } from '@travel/application/use-case/GetTripByIdUseCase';
import { ListTripsUseCase } from '@travel/application/use-case/ListTripsUseCase';
import { RedistributeTravelerSharesUseCase } from '@travel/application/use-case/RedistributeTravelerSharesUseCase';
import { ResolveDestinationGeoUseCase } from '@travel/application/use-case/ResolveDestinationGeoUseCase';
import { SetTravelModeUseCase } from '@travel/application/use-case/SetTravelModeUseCase';
import { UpdateTripUseCase } from '@travel/application/use-case/UpdateTripUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripGroup, TripStatus } from '@travel/domain/enum';

const spies = {
  count: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  families: jest.fn(),
  get: jest.fn(),
  guests: jest.fn(),
  icons: jest.fn(),
  keptCategories: jest.fn(),
  list: jest.fn(),
  members: jest.fn(),
  mode: jest.fn(),
  redistribute: jest.fn(),
  releaseRows: jest.fn(),
  removeFiles: jest.fn(),
  resolveGeo: jest.fn(),
  setMode: jest.fn(),
  update: jest.fn(),
};
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { archived: false, owner: 'FAMILY', ownerId: 'fam-1' },
];
let setup: TripService;

function provide(token: Type, execute: jest.Mock) {
  return { provide: token, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.members.mockResolvedValue([
    { status: 'JOINED', userId: 'user-1' },
    { status: 'JOINED', userId: 'user-2' },
    { status: 'PENDING', userId: 'user-3' },
    { status: 'JOINED', userId: null },
  ]);
  spies.icons.mockResolvedValue([{ name: 'airplane' }]);
  spies.count.mockResolvedValue(0);

  const module = await Test.createTestingModule({
    providers: [
      {
        provide: TripWalletValuationService,
        useValue: {
          accountIdsOf: jest.fn().mockResolvedValue([]),
          figures: jest.fn().mockResolvedValue(null),
          valuationOf: jest.fn().mockResolvedValue(undefined),
        },
      },
      TripService,
      provide(ListTripsUseCase, spies.list),
      provide(GetTripByIdUseCase, spies.get),
      provide(CreateTripUseCase, spies.create),
      provide(UpdateTripUseCase, spies.update),
      provide(DeleteTripUseCase, spies.delete),
      provide(GetGuestSuggestionsUseCase, spies.guests),
      provide(GetUserFamilyAccessUseCase, spies.families),
      provide(GetFamilyMembersUseCase, spies.members),
      provide(GetCategoryIconsUseCase, spies.icons),
      provide(CountTripRowsUseCase, spies.count),
      provide(GetActiveTravelModeTripsUseCase, spies.mode),
      provide(SetTravelModeUseCase, spies.setMode),
      provide(ResolveDestinationGeoUseCase, spies.resolveGeo),
      provide(RedistributeTravelerSharesUseCase, spies.redistribute),
      { provide: TripBudgetService, useValue: { keptCategoriesForMove: spies.keptCategories } },
      { provide: TripSettlementService, useValue: { releaseTripRows: spies.releaseRows } },
      { provide: AttachmentFilesService, useValue: { removeAfterCommit: spies.removeFiles } },
    ],
  }).compile();

  setup = module.get(TripService);
});

describe('TripService', () => {
  describe('travelers with shares (spec 159)', () => {
    const travelers = [{ kind: 'MEMBER', userId: 'user-1' }];

    it('SHOULD answer 409 TRAVELER_HAS_SHARES while the user has not confirmed', async () => {
      spies.get.mockResolvedValue({ ...tripFixture(), readOnly: false });
      spies.redistribute.mockResolvedValue({
        conflicts: [{ id: 'tr-2', name: 'Guest One', paidCount: 0, shareCount: 2 }],
        redistributed: false,
      });

      await expect(setup.update('user-1', 'trip-1', { travelers })).rejects.toMatchObject({
        response: {
          code: 'TRAVELER_HAS_SHARES',
          travelers: [expect.objectContaining({ id: 'tr-2' })],
        },
        status: 409,
      });
      expect(spies.update).not.toHaveBeenCalled();
    });

    it('SHOULD redistribute first AND save the trip when the user confirmed', async () => {
      spies.get.mockResolvedValue({ ...tripFixture(), readOnly: false });
      spies.update.mockResolvedValue({ ...tripFixture(), readOnly: false });
      spies.redistribute.mockResolvedValue({ deletedGuestExpenses: 1, redistributed: true });

      await setup.update('user-1', 'trip-1', { redistributeShares: true, travelers });

      expect(spies.redistribute).toHaveBeenCalledWith(
        expect.objectContaining({ confirm: true, travelers, tripId: 'trip-1' }),
      );
      expect(spies.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('idea views and weather (spec 164)', () => {
    it('SHOULD return the idea fields with null dates, estimate, note AND idea block', async () => {
      const idea = tripFixture({
        durationDays: 15,
        endDate: undefined,
        estimateAmount: 900_000,
        estimateMode: 'PER_PERSON' as never,
        notes: 'Cherry blossom',
        startDate: undefined,
        status: TripStatus.IDEA,
        whenMonth: 4,
        whenYear: 2028,
      });
      spies.get.mockResolvedValue({
        ...idea,
        estimate: {
          amount: 900_000,
          mode: 'PER_PERSON',
          perPerson: 900_000,
          total: 1_800_000,
        },
        idea: { durationDays: 15, placeCount: 3, whenMonth: 4, whenYear: 2028 },
        readOnly: false,
      });

      const { item } = await setup.get('user-1', 'trip-1');

      expect(item).toMatchObject({
        endDate: null,
        estimate: { total: 1_800_000 },
        idea: {
          durationDays: 15,
          estimate: { total: 1_800_000 },
          placeCount: 3,
          whenMonth: 4,
          whenYear: 2028,
        },
        notes: 'Cherry blossom',
        startDate: null,
        status: 'IDEA',
      });
      expect(item).not.toHaveProperty('suggestedStatus');
    });

    it('SHOULD never resolve weather for an idea (FR 24)', async () => {
      const response = {
        item: {
          destinations: [{ countryCode: 'PT', geoStatus: 'PENDING', id: 'dest-1', name: 'Lisbon' }],
          id: 'trip-1',
          status: 'IDEA',
        },
      };

      expect(await setup.withResolvedGeo('user-1', response as never, 'en', '2027-04-12')).toBe(
        response,
      );
      expect(spies.resolveGeo).not.toHaveBeenCalled();
    });

    it('SHOULD pass the finance row counter to the update (FR 18)', async () => {
      spies.get.mockResolvedValue({ ...tripFixture(), readOnly: false });
      spies.update.mockResolvedValue({ ...tripFixture(), readOnly: false });

      await setup.update('user-1', 'trip-1', { status: 'IDEA' });
      const input = spies.update.mock.calls[0][0] as {
        countExpenseRows?: (id: string) => Promise<number>;
      };

      await expect(input.countExpenseRows?.('trip-1')).resolves.toBe(0);
      expect(spies.count).toHaveBeenCalledWith({ tripId: 'trip-1' });
    });
  });

  describe('weather city (spec 158)', () => {
    const pending = {
      countryCode: 'PT',
      geo: null,
      geoStatus: 'PENDING' as never,
      id: 'dest-1',
      name: 'Lisbon',
    };
    const resolved = {
      ...pending,
      geo: {
        elevation: 2,
        label: 'Lisboa, Lisboa, Portugal',
        latitude: 1,
        longitude: 2,
        sourceId: 3,
        timezone: 'Europe/Lisbon',
      },
      geoStatus: 'RESOLVED' as never,
    };

    it('SHOULD show the geo status AND the label of a destination in the trip output', async () => {
      spies.get.mockResolvedValue({
        ...tripFixture({ destinations: [resolved, pending] }),
        readOnly: false,
      });

      const { item } = await setup.get('user-1', 'trip-1');

      expect(item.destinations).toEqual([
        {
          countryCode: 'PT',
          geoLabel: 'Lisboa, Lisboa, Portugal',
          geoStatus: 'RESOLVED',
          id: 'dest-1',
          name: 'Lisbon',
        },
        { countryCode: 'PT', geoStatus: 'PENDING', id: 'dest-1', name: 'Lisbon' },
      ]);
    });

    it('SHOULD resolve the pending destinations AND answer with the trip read again', async () => {
      const response = {
        item: { destinations: [{ geoStatus: 'PENDING', id: 'dest-1' }], id: 'trip-1' },
      };

      spies.get.mockResolvedValue({
        ...tripFixture({ destinations: [resolved] }),
        readOnly: false,
      });

      const result = await setup.withResolvedGeo('user-1', response as never, 'pt', '2027-04-12');

      expect(spies.resolveGeo).toHaveBeenCalledWith({ destinationIds: ['dest-1'], language: 'pt' });
      expect(result.item.destinations[0]).toMatchObject({ geoStatus: 'RESOLVED' });
    });

    it('SHOULD answer as it is WHEN nothing is pending OR the lookup fails', async () => {
      const done = {
        item: { destinations: [{ geoStatus: 'RESOLVED', id: 'dest-1' }], id: 'trip-1' },
      };

      expect(await setup.withResolvedGeo('user-1', done as never, 'en')).toBe(done);
      expect(spies.resolveGeo).not.toHaveBeenCalled();

      const waiting = {
        item: { destinations: [{ geoStatus: 'PENDING', id: 'dest-1' }], id: 'trip-1' },
      };

      spies.resolveGeo.mockRejectedValue(new Error('db'));

      expect(await setup.withResolvedGeo('user-1', waiting as never, 'en')).toBe(waiting);
    });
  });

  it('SHOULD shape a trip omitting the empty currency, suggestion, former member flag AND user id', async () => {
    spies.get.mockResolvedValue({
      ...tripFixture({
        currency: 'EUR',
        travelers: [
          {
            formerMember: true,
            id: 'a',
            kind: 'GUEST' as never,
            name: 'Old',
            travelModeOff: false,
            userId: null,
          },
          {
            formerMember: false,
            id: 'b',
            kind: 'MEMBER' as never,
            name: 'Me',
            travelModeOff: false,
            userId: 'user-1',
          },
        ],
      }),
      readOnly: false,
      suggestedStatus: TripStatus.IN_PROGRESS,
    });

    const { item } = await setup.get('user-1', 'trip-1', '2027-04-12');

    expect(item).toMatchObject({
      currency: 'EUR',
      owner: { id: 'user-1', type: 'USER' },
      readOnly: false,
      suggestedStatus: 'IN_PROGRESS',
    });
    expect(item.travelers).toEqual([
      { formerMember: true, id: 'a', kind: 'GUEST', name: 'Old' },
      { id: 'b', kind: 'MEMBER', name: 'Me', userId: 'user-1' },
    ]);
    expect(spies.get).toHaveBeenCalledWith({
      accessibleOwners: owners,
      id: 'trip-1',
      today: '2027-04-12',
    });

    spies.get.mockResolvedValue({ ...tripFixture(), readOnly: true });
    const plain = (await setup.get('user-1', 'trip-1')).item;

    expect(plain).not.toHaveProperty('currency');
    expect(plain).not.toHaveProperty('suggestedStatus');
  });

  it('SHOULD carry the number of linked rows on the detail (spec 144 rule 15)', async () => {
    spies.get.mockResolvedValue({ ...tripFixture({ id: 'trip-9' }), readOnly: false });
    spies.count.mockResolvedValue(9);

    const { item } = await setup.get('user-1', 'trip-9');

    expect(item.linkedCount).toBe(9);
    expect(spies.count).toHaveBeenCalledWith({ tripId: 'trip-9' });
  });

  it('SHOULD list for the caller with the UTC day when the client sends none', async () => {
    spies.list.mockResolvedValue({
      counts: { cancelled: 0, ideas: 0, inProgress: 0, past: 0, upcoming: 1 },
      items: [{ ...tripFixture(), readOnly: false }],
      nextCursor: null,
    });

    const result = await setup.list('user-1', {
      group: TripGroup.CURRENT,
      includeCancelled: false,
    });

    expect(result.items).toHaveLength(1);
    expect(spies.list).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: owners,
        group: 'CURRENT',
        today: new Date().toISOString().slice(0, 10),
      }),
    );
  });

  it('SHOULD create a personal trip with the caller as the only possible member, no icon lookup without an icon', async () => {
    spies.create.mockResolvedValue({ ...tripFixture(), readOnly: false });

    await setup.create(
      'user-1',
      { ownerId: 'user-1', ownerType: 'USER', userId: 'spoofed' },
      '2027-01-01',
    );

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: owners,
        iconCatalog: undefined,
        memberUserIds: ['user-1'],
        today: '2027-01-01',
        userId: 'user-1',
      }),
    );
    expect(spies.icons).not.toHaveBeenCalled();
  });

  it('SHOULD create a family trip with the joined members as possible travelers AND the icon catalog', async () => {
    spies.create.mockResolvedValue({ ...tripFixture(), readOnly: false });

    await setup.create('user-1', { icon: 'airplane', ownerId: 'fam-1', ownerType: 'FAMILY' });

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({ iconCatalog: ['airplane'], memberUserIds: ['user-1', 'user-2'] }),
    );
  });

  it('SHOULD give no possible members for a family the caller is not in, or one that cannot be read', async () => {
    spies.create.mockResolvedValue({ ...tripFixture(), readOnly: false });

    await setup.create('user-1', { ownerId: 'other', ownerType: 'FAMILY' });
    expect(spies.create).toHaveBeenLastCalledWith(expect.objectContaining({ memberUserIds: [] }));

    spies.members.mockRejectedValue(new Error('404'));
    await setup.create('user-1', { ownerId: 'fam-1', ownerType: 'FAMILY' });
    expect(spies.create).toHaveBeenLastCalledWith(expect.objectContaining({ memberUserIds: [] }));
  });

  it('SHOULD hand the budget categories the family keeps to the update WHEN a personal trip moves (spec 146)', async () => {
    spies.get.mockResolvedValue({ ...tripFixture(), readOnly: false });
    spies.update.mockResolvedValue({ ...tripFixture(), readOnly: false });
    spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
    spies.members.mockResolvedValue([]);
    spies.keptCategories.mockResolvedValue(['cat-1']);

    await setup.update('user-1', 'trip-1', { ownerId: 'fam-1', ownerType: 'FAMILY' });

    expect(spies.keptCategories).toHaveBeenCalledWith(expect.anything(), 'trip-1', 'fam-1');
    expect(spies.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ keepBudgetCategoryIds: ['cat-1'] }),
    );

    spies.keptCategories.mockClear();
    await setup.update('user-1', 'trip-1', { name: 'Z' });

    expect(spies.keptCategories).not.toHaveBeenCalled();
  });

  it('SHOULD update a trip taking the members from the owner it has, or from the family it moves to', async () => {
    spies.get.mockResolvedValue({
      ...tripFixture({ owner: 'FAMILY' as never, ownerId: 'fam-1' }),
      readOnly: false,
    });
    spies.update.mockResolvedValue({ ...tripFixture(), readOnly: false });

    await setup.update('user-1', 'trip-1', { name: 'X' }, '2027-01-01');
    expect(spies.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'trip-1', memberUserIds: ['user-1', 'user-2'], name: 'X' }),
    );

    spies.get.mockResolvedValue({ ...tripFixture(), readOnly: false });
    await setup.update('user-1', 'trip-1', { ownerId: 'fam-1', ownerType: 'FAMILY' });
    expect(spies.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ memberUserIds: ['user-1', 'user-2'] }),
    );

    await setup.update('user-1', 'trip-1', { name: 'Y' });
    expect(spies.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ memberUserIds: ['user-1'] }),
    );
  });

  it('SHOULD delete AND read the guest suggestions for the caller', async () => {
    spies.guests.mockResolvedValue(['Marta']);
    spies.delete.mockResolvedValue({ storageKeys: ['k1'] });

    await setup.delete('user-1', 'trip-1');
    expect(spies.removeFiles).toHaveBeenCalledWith(['k1']);
    await expect(setup.getGuestSuggestions('user-1', 'user-1', 'Mar')).resolves.toEqual({
      items: ['Marta'],
    });
    expect(spies.delete).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'trip-1' });
    expect(spies.guests).toHaveBeenCalledWith({
      accessibleOwners: owners,
      ownerId: 'user-1',
      q: 'Mar',
    });
  });

  it('SHOULD answer the travel mode of the caller on every trip view (spec 145)', async () => {
    spies.get.mockResolvedValue({
      ...tripFixture({ status: TripStatus.IN_PROGRESS }),
      readOnly: false,
    });

    expect((await setup.get('user-1', 'trip-1')).item.travelMode).toEqual({
      available: true,
      enabled: true,
    });

    spies.get.mockResolvedValue({
      ...tripFixture({ status: TripStatus.IN_PROGRESS }),
      readOnly: true,
    });

    expect((await setup.get('user-1', 'trip-1')).item.travelMode).toEqual({
      available: false,
      enabled: false,
    });
  });

  it('SHOULD read the active trips of the caller AND forward the mode switch (spec 145)', async () => {
    spies.mode.mockResolvedValue({ defaultTripId: null, trips: [] });

    expect(await setup.getTravelMode('user-1')).toEqual({
      defaultTripId: null,
      trips: [],
      walletAccountIds: [],
    });
    expect(spies.mode).toHaveBeenCalledWith({ accessibleOwners: owners, userId: 'user-1' });

    await setup.setTravelMode('user-1', 'trip-1', false);

    expect(spies.setMode).toHaveBeenCalledWith({
      accessibleOwners: owners,
      enabled: false,
      id: 'trip-1',
      userId: 'user-1',
    });
  });
});
