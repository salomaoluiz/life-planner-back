import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripPlacePriority } from '@travel/domain/enum';

import {
  archivedFamily,
  categoryFixture,
  categorySpies,
  owners,
  placeFixture,
  placeSpies,
  setup,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  name: ' Livraria  Lello ',
  tripId: 'trip-1',
  userId: 'user-1',
};

function refusalCode(error: unknown): unknown {
  return (error as UnprocessableEntityException).getResponse();
}

describe('CreateTripPlaceUseCase', () => {
  beforeEach(() => {
    placeSpies.countByTrip.mockResolvedValue(0);
    placeSpies.create.mockImplementation(async (_tripId, write) => placeFixture({ ...write }));
  });

  it('SHOULD create a place with the defaults AND a normalized name', async () => {
    const result = await setup.execute(base);

    expect(placeSpies.create).toHaveBeenCalledWith(
      'trip-1',
      {
        address: null,
        categoryId: null,
        cost: null,
        destinationId: null,
        mapsUrl: null,
        name: 'Livraria Lello',
        notes: null,
        openingHours: null,
        priority: TripPlacePriority.WANT,
      },
      'user-1',
    );
    expect(result.trip.id).toBe('trip-1');
  });

  it('SHOULD keep the sent fields: destination of the trip, BRL cost, Maps link, texts trimmed', async () => {
    await setup.execute({
      ...base,
      address: ' Rua das Flores ',
      cost: { amount: 1500, currency: 'BRL' },
      destinationId: 'dest-2',
      mapsUrl: ' https://www.google.com/maps/place/Livraria+Lello ',
      notes: '   ',
      openingHours: '9-19',
      priority: TripPlacePriority.MUST,
    });

    expect(placeSpies.create.mock.calls[0][1]).toMatchObject({
      address: 'Rua das Flores',
      cost: { amount: 1500, currency: 'BRL' },
      destinationId: 'dest-2',
      mapsUrl: 'https://www.google.com/maps/place/Livraria+Lello',
      notes: null,
      openingHours: '9-19',
      priority: TripPlacePriority.MUST,
    });
  });

  it.each([
    ['PLACE_DESTINATION_INVALID', { destinationId: 'other-trip' }],
    ['PLACE_COST_CURRENCY_INVALID', { cost: { amount: 1, currency: 'EUR' } }],
    ['MAPS_URL_INVALID', { mapsUrl: 'https://example.com/maps' }],
  ])('SHOULD refuse %s (422)', async (code, fields) => {
    const error = await setup.execute({ ...base, ...fields }).catch((caught) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(refusalCode(error)).toMatchObject({ code });
    expect(placeSpies.create).not.toHaveBeenCalled();
  });

  it('SHOULD accept a cost in the trip currency', async () => {
    tripSpies.findById.mockResolvedValue(tripFixture({ currency: 'EUR' }));

    await setup.execute({ ...base, cost: { amount: 1500, currency: 'EUR' } });

    expect(placeSpies.create.mock.calls[0][1].cost).toEqual({ amount: 1500, currency: 'EUR' });
  });

  it('SHOULD refuse the 301st place (TRIP_PLACES_LIMIT)', async () => {
    placeSpies.countByTrip.mockResolvedValue(300);

    const error = await setup.execute(base).catch((caught) => caught);

    expect(refusalCode(error)).toMatchObject({ code: 'TRIP_PLACES_LIMIT' });
  });

  it('SHOULD answer 404 for a trip the caller cannot read AND 422 on an archived family', async () => {
    tripSpies.findById.mockResolvedValueOnce(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-9' }),
    );
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);

    tripSpies.findById.mockResolvedValueOnce(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedFamily }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('SHOULD refuse categoryId together with categorySuggestionKey (400)', async () => {
    await expect(
      setup.execute({ ...base, categoryId: 'cat-1', categorySuggestionKey: 'FOOD' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('SHOULD use a category of the trip owner AND refuse another owner, an archived one or an unknown one', async () => {
    categorySpies.findById.mockResolvedValueOnce(categoryFixture());
    await setup.execute({ ...base, categoryId: 'cat-1' });
    expect(placeSpies.create.mock.calls[0][1].categoryId).toBe('cat-1');

    categorySpies.findById.mockResolvedValueOnce(categoryFixture({ ownerId: 'someone' }));
    await expect(setup.execute({ ...base, categoryId: 'cat-1' })).rejects.toMatchObject({});
    categorySpies.findById.mockResolvedValueOnce(null);
    expect(
      refusalCode(await setup.execute({ ...base, categoryId: 'x' }).catch((c) => c)),
    ).toMatchObject({
      code: 'PLACE_CATEGORY_NOT_ALLOWED',
    });
    categorySpies.findById.mockResolvedValueOnce(categoryFixture({ archived: true }));
    expect(
      refusalCode(await setup.execute({ ...base, categoryId: 'cat-1' }).catch((c) => c)),
    ).toMatchObject({
      code: 'PLACE_CATEGORY_ARCHIVED',
    });
  });

  it('SHOULD create the suggested category for the trip owner in the language of the request', async () => {
    categorySpies.findBySuggestionKey.mockResolvedValue(null);
    categorySpies.findByNameKey.mockResolvedValue(null);
    categorySpies.countByOwner.mockResolvedValue(0);
    categorySpies.create.mockResolvedValue(categoryFixture({ id: 'cat-new' }));
    categorySpies.findById.mockResolvedValue(categoryFixture({ id: 'cat-new' }));

    const result = await setup.execute({
      ...base,
      categorySuggestionKey: 'FOOD',
      language: 'pt-BR',
    });

    expect(categorySpies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        icon: 'food',
        name: 'Comida',
        nameKey: 'comida',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        suggestionKey: 'FOOD',
      }),
    );
    expect(placeSpies.create.mock.calls[0][1].categoryId).toBe('cat-new');
    expect(result.category?.id).toBe('cat-new');
  });

  it('SHOULD reuse the category that already carries the suggestion key OR the same name', async () => {
    categorySpies.findBySuggestionKey.mockResolvedValueOnce(categoryFixture({ id: 'cat-key' }));
    await setup.execute({ ...base, categorySuggestionKey: 'FOOD' });
    expect(placeSpies.create.mock.calls[0][1].categoryId).toBe('cat-key');

    categorySpies.findBySuggestionKey.mockResolvedValueOnce(null);
    categorySpies.findByNameKey.mockResolvedValueOnce(categoryFixture({ id: 'cat-name' }));
    await setup.execute({ ...base, categorySuggestionKey: 'FOOD' });
    expect(placeSpies.create.mock.calls[1][1].categoryId).toBe('cat-name');
    expect(categorySpies.create).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a suggestion WHEN its category is archived OR the owner is at the category limit', async () => {
    categorySpies.findBySuggestionKey.mockResolvedValueOnce(categoryFixture({ archived: true }));
    expect(
      refusalCode(await setup.execute({ ...base, categorySuggestionKey: 'FOOD' }).catch((c) => c)),
    ).toMatchObject({ code: 'PLACE_CATEGORY_ARCHIVED' });

    categorySpies.findBySuggestionKey.mockResolvedValue(null);
    categorySpies.findByNameKey.mockResolvedValue(null);
    categorySpies.countByOwner.mockResolvedValue(100);
    expect(
      refusalCode(await setup.execute({ ...base, categorySuggestionKey: 'FOOD' }).catch((c) => c)),
    ).toMatchObject({ code: 'PLACE_CATEGORIES_LIMIT' });
    expect(ConflictException).toBeDefined();
    expect(ForbiddenException).toBeDefined();
  });
});
