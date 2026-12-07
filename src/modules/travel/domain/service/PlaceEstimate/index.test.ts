import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { TripPlacePriority } from '@travel/domain/enum';

import { estimatePlaces } from './index';

function factor(currency: string): number {
  return currency === 'JPY' ? 1 : 100;
}
function place(
  priority: TripPlacePriority,
  cost: { amount: number; currency: string } | null,
  visited = false,
): TripPlaceEntity {
  return {
    address: null,
    categoryId: null,
    cost,
    destinationId: null,
    id: Math.random().toString(),
    mapsUrl: null,
    name: 'p',
    notes: null,
    openingHours: null,
    priority,
    tripId: 't',
    visit: visited ? { rating: null, recommend: null, visitedOn: '2027-04-14' } : null,
  };
}

describe('estimatePlaces', () => {
  const places = [
    place(TripPlacePriority.MUST, { amount: 1500, currency: 'EUR' }),
    place(TripPlacePriority.WANT, { amount: 4000, currency: 'BRL' }),
    place(TripPlacePriority.MAYBE, { amount: 99999, currency: 'BRL' }),
  ];

  it('SHOULD add Must see and Want to go with the rate: 15 EUR at 6.12 + R$ 40 = R$ 131.80', () => {
    expect(estimatePlaces(places, [{ currency: 'EUR', rate: '6.12' }], factor)).toEqual({
      brl: 13180,
      missing: [],
      stillToVisit: false,
    });
  });

  it('SHOULD list a currency without a rate apart', () => {
    expect(estimatePlaces(places, [], factor)).toEqual({
      brl: 4000,
      missing: [{ amount: 1500, currency: 'EUR' }],
      stillToVisit: false,
    });
  });

  it('SHOULD skip visited places once any is visited AND flag stillToVisit', () => {
    const result = estimatePlaces(
      [...places, place(TripPlacePriority.MUST, { amount: 100000, currency: 'BRL' }, true)],
      [{ currency: 'EUR', rate: '6' }],
      factor,
    );

    expect(result).toEqual({ brl: 13000, missing: [], stillToVisit: true });
  });

  it('SHOULD return null when no counted place has a cost', () => {
    expect(estimatePlaces([place(TripPlacePriority.MUST, null)], [], factor)).toBeNull();
    expect(
      estimatePlaces([place(TripPlacePriority.MAYBE, { amount: 1, currency: 'BRL' })], [], factor),
    ).toBeNull();
  });
});
