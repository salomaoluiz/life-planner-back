import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { TripPlacePriority } from '@travel/domain/enum';

import { countPlaces, orderPlaces } from './index';

function place(id: string, over: Partial<TripPlaceEntity> = {}): TripPlaceEntity {
  return {
    address: null,
    categoryId: null,
    cost: null,
    destinationId: null,
    id,
    mapsUrl: null,
    name: id,
    notes: null,
    openingHours: null,
    priority: TripPlacePriority.WANT,
    tripId: 't',
    visit: null,
    ...over,
  };
}

describe('PlaceOrder', () => {
  const visit = { rating: null, recommend: null, visitedOn: '2027-04-14' };
  const list = [
    place('b', { visit }),
    place('z', { priority: TripPlacePriority.MAYBE }),
    place('a', { priority: TripPlacePriority.MUST }),
    place('c'),
  ];

  it('SHOULD order not visited first, then priority, then name', () => {
    expect(orderPlaces(list).map((item) => item.id)).toEqual(['a', 'c', 'z', 'b']);
  });

  it('SHOULD count total, must see and visited', () => {
    expect(countPlaces(list)).toEqual({ must: 1, total: 4, visited: 1 });
  });
});
