import { Test } from '@nestjs/testing';

import { PlaceService } from '@api/travel/v1/place.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { ClearPlaceVisitedUseCase } from '@travel/application/use-case/ClearPlaceVisitedUseCase';
import { CreatePlaceCategoryUseCase } from '@travel/application/use-case/CreatePlaceCategoryUseCase';
import { CreateTripPlaceUseCase } from '@travel/application/use-case/CreateTripPlaceUseCase';
import { DeletePlaceCategoryUseCase } from '@travel/application/use-case/DeletePlaceCategoryUseCase';
import { DeleteTripPlaceUseCase } from '@travel/application/use-case/DeleteTripPlaceUseCase';
import { ListPlaceCategoriesUseCase } from '@travel/application/use-case/ListPlaceCategoriesUseCase';
import { ListTripPlacesUseCase } from '@travel/application/use-case/ListTripPlacesUseCase';
import { ListVisitedPlacesUseCase } from '@travel/application/use-case/ListVisitedPlacesUseCase';
import { SetPlaceVisitedUseCase } from '@travel/application/use-case/SetPlaceVisitedUseCase';
import { UpdatePlaceCategoryUseCase } from '@travel/application/use-case/UpdatePlaceCategoryUseCase';
import { UpdateTripPlaceUseCase } from '@travel/application/use-case/UpdateTripPlaceUseCase';
import {
  categoryFixture,
  placeFixture,
  visitedFixture,
} from '@travel/domain/entity/mocks/place.fixture';

const spies = {
  clear: jest.fn(),
  createCategory: jest.fn(),
  createPlace: jest.fn(),
  deleteCategory: jest.fn(),
  deletePlace: jest.fn(),
  families: jest.fn(),
  fxRates: jest.fn(),
  icons: jest.fn(),
  listCategories: jest.fn(),
  listPlaces: jest.fn(),
  listVisited: jest.fn(),
  setVisited: jest.fn(),
  updateCategory: jest.fn(),
  updatePlace: jest.fn(),
};
const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
];
const full = placeFixture({
  address: 'Rua das Flores',
  categoryId: 'cat-1',
  cost: { amount: 1500, currency: 'EUR' },
  destinationId: 'dest-2',
  mapsUrl: 'https://maps.app.goo.gl/x',
  notes: 'note',
  openingHours: '9-19',
  visit: { rating: 4, recommend: null, visitedOn: '2027-04-14' },
});

let setup: PlaceService;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1' }]);

  const module = await Test.createTestingModule({
    providers: [
      PlaceService,
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
      { provide: GetCategoryIconsUseCase, useValue: { execute: spies.icons } },
      { provide: GetFxRatesOnOrBeforeUseCase, useValue: { execute: spies.fxRates } },
      { provide: ListTripPlacesUseCase, useValue: { execute: spies.listPlaces } },
      { provide: CreateTripPlaceUseCase, useValue: { execute: spies.createPlace } },
      { provide: UpdateTripPlaceUseCase, useValue: { execute: spies.updatePlace } },
      { provide: DeleteTripPlaceUseCase, useValue: { execute: spies.deletePlace } },
      { provide: SetPlaceVisitedUseCase, useValue: { execute: spies.setVisited } },
      { provide: ClearPlaceVisitedUseCase, useValue: { execute: spies.clear } },
      { provide: ListVisitedPlacesUseCase, useValue: { execute: spies.listVisited } },
      { provide: ListPlaceCategoriesUseCase, useValue: { execute: spies.listCategories } },
      { provide: CreatePlaceCategoryUseCase, useValue: { execute: spies.createCategory } },
      { provide: UpdatePlaceCategoryUseCase, useValue: { execute: spies.updateCategory } },
      { provide: DeletePlaceCategoryUseCase, useValue: { execute: spies.deleteCategory } },
    ],
  }).compile();

  setup = module.get(PlaceService);
});

describe('PlaceService', () => {
  it('SHOULD list the places with the estimate, the lookups AND a rate reader for the day of the caller', async () => {
    spies.listPlaces.mockResolvedValue({
      canWrite: true,
      categories: [categoryFixture()],
      counts: { must: 1, total: 2, visited: 1 },
      estimate: { brl: 13180, missing: [], stillToVisit: true },
      items: [full, placeFixture({ id: 'p2' })],
      scheduledOn: { p2: [], 'place-1': ['2027-04-14'] },
    });
    spies.fxRates.mockResolvedValue([{ currency: 'EUR', date: '2027-04-12', rate: '6.12' }]);

    const result = await setup.listPlaces('user-1', 'trip-1', false, '2027-04-12');

    expect(result).toEqual({
      canWrite: true,
      counts: { must: 1, total: 2, visited: 1 },
      estimate: { brl: 13180, missing: [], stillToVisit: true },
      items: [
        {
          address: 'Rua das Flores',
          categoryId: 'cat-1',
          cost: { amount: 1500, currency: 'EUR' },
          destinationId: 'dest-2',
          id: 'place-1',
          mapsUrl: 'https://maps.app.goo.gl/x',
          name: 'Livraria Lello',
          notes: 'note',
          openingHours: '9-19',
          priority: 'WANT',
          scheduledOn: ['2027-04-14'],
          visit: { rating: 4, visitedOn: '2027-04-14' },
        },
        { id: 'p2', name: 'Livraria Lello', priority: 'WANT', scheduledOn: [] },
      ],
      lookups: {
        categories: [
          { archived: false, color: '#E8590C', icon: 'food', id: 'cat-1', name: 'Food' },
        ],
      },
    });

    const input = spies.listPlaces.mock.calls[0][0];

    expect(input.accessibleOwners).toEqual(owners);
    expect(input.minorFactor('EUR')).toBe(100);
    await expect(input.resolveRates(['EUR'])).resolves.toEqual([{ currency: 'EUR', rate: '6.12' }]);
    expect(spies.fxRates).toHaveBeenCalledWith({
      needs: [{ currency: 'EUR', date: '2027-04-12' }],
    });
  });

  it('SHOULD omit the estimate WHEN there is none AND default the day to today (UTC)', async () => {
    spies.listPlaces.mockResolvedValue({
      canWrite: false,
      categories: [],
      counts: { must: 0, total: 0, visited: 0 },
      estimate: null,
      items: [],
    });

    spies.fxRates.mockResolvedValue([]);

    const result = await setup.listPlaces('user-1', 'trip-1', true);

    expect(result).not.toHaveProperty('estimate');
    expect(spies.listPlaces.mock.calls[0][0].summary).toBe(true);
    await spies.listPlaces.mock.calls[0][0].resolveRates(['USD']);
    expect(spies.fxRates.mock.calls[0][0].needs[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('SHOULD create AND update a place with the language of the request', async () => {
    spies.createPlace.mockResolvedValue({ category: categoryFixture(), place: full });
    spies.updatePlace.mockResolvedValue({ category: null, place: placeFixture() });

    const created = await setup.createPlace('user-1', 'trip-1', { name: 'x' }, 'pt-BR,pt;q=0.9');
    const updated = await setup.updatePlace('user-1', 'place-1', { name: 'y' }, undefined);

    expect(spies.createPlace).toHaveBeenCalledWith(
      expect.objectContaining({ language: 'pt-BR', name: 'x', tripId: 'trip-1', userId: 'user-1' }),
    );
    expect(spies.updatePlace).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'place-1', language: 'en-US' }),
    );
    expect(created.lookups.categories).toHaveLength(1);
    expect(updated.lookups.categories).toEqual([]);
  });

  it('SHOULD prefer the language the app sends in the body over the header', async () => {
    spies.createPlace.mockResolvedValue({ category: null, place: placeFixture() });

    await setup.createPlace('user-1', 'trip-1', { language: 'pt-BR', name: 'x' }, 'en-US');

    expect(spies.createPlace).toHaveBeenCalledWith(expect.objectContaining({ language: 'pt-BR' }));
  });

  it('SHOULD delete a place AND set or clear its visit', async () => {
    spies.setVisited.mockResolvedValue(full);
    spies.clear.mockResolvedValue(placeFixture());

    await setup.deletePlace('user-1', 'place-1');
    const set = await setup.setVisit('user-1', 'place-1', { visitedOn: '2027-04-14' });
    const cleared = await setup.clearVisit('user-1', 'place-1');

    expect(spies.deletePlace).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'place-1' });
    expect(set.item.visit).toEqual({ rating: 4, visitedOn: '2027-04-14' });
    expect(cleared.item).not.toHaveProperty('visit');
  });

  it('SHOULD list the visited places with the rating and recommend, only when set', async () => {
    spies.listVisited.mockResolvedValue({
      categories: [],
      items: [
        visitedFixture({
          categoryId: 'cat-1',
          mapsUrl: 'https://maps.app.goo.gl/x',
          notes: 'Worth the queue',
        }),
        visitedFixture({
          id: 'p2',
          visit: { rating: null, recommend: false, visitedOn: '2027-04-01' },
        }),
      ],
      nextCursor: 'next',
    });

    const result = await setup.listVisited('user-1', { q: 'lello' });

    expect(result.nextCursor).toBe('next');
    expect(result.items[0]).toMatchObject({
      categoryId: 'cat-1',
      countryCode: 'PT',
      destinationName: 'Porto',
      mapsUrl: 'https://maps.app.goo.gl/x',
      notes: 'Worth the queue',
      tripName: 'Portugal trip',
      visit: { rating: 5, recommend: true, visitedOn: '2027-04-20' },
    });
    expect(result.items[1].visit).toEqual({ recommend: false, visitedOn: '2027-04-01' });
    expect(spies.listVisited).toHaveBeenCalledWith({ accessibleOwners: owners, q: 'lello' });
  });

  it('SHOULD list the categories with their counts, the suggestions and the language', async () => {
    spies.listCategories.mockResolvedValue({
      items: [{ ...categoryFixture({ suggestionKey: 'FOOD' }), placeCount: 3 }],
      readOnly: false,
      suggestions: [{ color: '#1', icon: 'beach', key: 'BEACH', name: 'Beach' }],
    });

    const result = await setup.listCategories(
      'user-1',
      { ownerId: 'user-1', ownerType: 'USER' as never },
      'pt-BR',
    );

    expect(result.items[0]).toEqual({
      archived: false,
      color: '#E8590C',
      icon: 'food',
      id: 'cat-1',
      name: 'Food',
      placeCount: 3,
      suggestionKey: 'FOOD',
    });
    expect(result.suggestions).toHaveLength(1);
    expect(spies.listCategories).toHaveBeenCalledWith(
      expect.objectContaining({ language: 'pt-BR', ownerId: 'user-1', ownerType: 'USER' }),
    );
  });

  it('SHOULD create a category with the icon catalog, update it (catalog only with an icon) AND delete it', async () => {
    spies.icons.mockResolvedValue([{ name: 'food' }, { name: 'beach' }]);
    spies.createCategory.mockResolvedValue(categoryFixture());
    spies.updateCategory.mockResolvedValue(categoryFixture());

    await setup.createCategory('user-1', { name: 'Wine' });
    expect(spies.createCategory).toHaveBeenCalledWith(
      expect.objectContaining({ iconCatalog: ['food', 'beach'], name: 'Wine' }),
    );

    const created = await setup.updateCategory('user-1', 'cat-1', { icon: 'beach' });
    expect(spies.updateCategory).toHaveBeenLastCalledWith(
      expect.objectContaining({ iconCatalog: ['food', 'beach'], id: 'cat-1' }),
    );
    expect(created.item.placeCount).toBe(0);

    spies.icons.mockClear();
    await setup.updateCategory('user-1', 'cat-1', { archived: true });
    expect(spies.icons).not.toHaveBeenCalled();

    await setup.deleteCategory('user-1', 'cat-1');
    expect(spies.deleteCategory).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'cat-1' });
  });
});
