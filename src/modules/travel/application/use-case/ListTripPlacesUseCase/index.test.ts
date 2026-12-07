import { NotFoundException } from '@nestjs/common';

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

const base = { accessibleOwners: owners, id: 'trip-1' };

describe('ListTripPlacesUseCase', () => {
  const places = [
    placeFixture({ categoryId: 'cat-1', id: 'a', name: 'Zeta', priority: TripPlacePriority.MAYBE }),
    placeFixture({
      cost: { amount: 1500, currency: 'EUR' },
      id: 'b',
      name: 'Alpha',
      priority: TripPlacePriority.MUST,
    }),
    placeFixture({ cost: { amount: 4000, currency: 'BRL' }, id: 'c', name: 'Beta' }),
  ];

  beforeEach(() => {
    placeSpies.listByTrip.mockResolvedValue(places);
    categorySpies.findByIds.mockResolvedValue([categoryFixture()]);
  });

  it('SHOULD return the places in display order with counts, categories and the estimate', async () => {
    const resolveRates = jest.fn().mockResolvedValue([{ currency: 'EUR', rate: '6.12' }]);
    const result = await setup.execute({ ...base, minorFactor: () => 100, resolveRates });

    expect(result.items.map((place) => place.id)).toEqual(['b', 'c', 'a']);
    expect(result.counts).toEqual({ must: 1, total: 3, visited: 0 });
    expect(result.estimate).toEqual({ brl: 13180, missing: [], stillToVisit: false });
    expect(resolveRates).toHaveBeenCalledWith(['EUR']);
    expect(categorySpies.findByIds).toHaveBeenCalledWith(['cat-1']);
    expect(result.canWrite).toBe(true);
  });

  it('SHOULD list the currency without a rate apart WHEN no rate reader is given', async () => {
    const result = await setup.execute(base);

    expect(result.estimate).toEqual({
      brl: 4000,
      missing: [{ amount: 1500, currency: 'EUR' }],
      stillToVisit: false,
    });
  });

  it('SHOULD return only the first five AND no estimate WHEN summary is on', async () => {
    placeSpies.listByTrip.mockResolvedValue(
      Array.from({ length: 8 }, (_unused, index) =>
        placeFixture({ id: `p${index}`, name: `P${index}` }),
      ),
    );

    const result = await setup.execute({ ...base, summary: true });

    expect(result.items).toHaveLength(5);
    expect(result.counts.total).toBe(8);
    expect(result.estimate).toBeNull();
    expect(categorySpies.findByIds).not.toHaveBeenCalled();
  });

  it('SHOULD say read only for an archived family AND answer 404 for a trip that is not readable', async () => {
    tripSpies.findById.mockResolvedValue(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    expect((await setup.execute({ ...base, accessibleOwners: archivedFamily })).canWrite).toBe(
      false,
    );

    await expect(setup.execute({ ...base, accessibleOwners: [] })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
