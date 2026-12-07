import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { VisitedPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { TripPlacePriority } from '@travel/domain/enum';

import { compareVisited, formatVisitedCursor, parseVisitedCursor } from './index';

const visited: VisitedPlaceEntity = {
  address: null,
  categoryId: null,
  categoryKey: null,
  cost: null,
  countryCode: 'PT',
  destinationId: null,
  destinationName: 'Porto',
  id: 'p1',
  mapsUrl: null,
  name: 'Lello',
  notes: null,
  openingHours: null,
  priority: TripPlacePriority.MUST,
  tripId: 't',
  tripName: 'Trip',
  tripOwner: OwnerType.USER,
  tripOwnerId: 'u',
  visit: { rating: 5, recommend: true, visitedOn: '2027-04-20' },
};

describe('VisitedPlaceCursor', () => {
  it('SHOULD round trip a cursor', () => {
    expect(parseVisitedCursor(formatVisitedCursor(visited))).toEqual({
      countryCode: 'PT',
      destinationName: 'Porto',
      id: 'p1',
      visitedOn: '2027-04-20',
    });
  });

  it('SHOULD answer null for a malformed cursor', () => {
    expect(parseVisitedCursor('%%%')).toBeNull();
    expect(parseVisitedCursor(Buffer.from('{"a":1}').toString('base64url'))).toBeNull();
  });

  it('SHOULD order by country, destination, newest visit, id', () => {
    const base = { countryCode: 'PT', destinationName: 'Porto', id: 'a', visitedOn: '2027-04-20' };

    expect(compareVisited({ ...base, countryCode: 'ES' }, base)).toBeLessThan(0);
    expect(compareVisited({ ...base, destinationName: 'Lisbon' }, base)).toBeLessThan(0);
    expect(compareVisited({ ...base, visitedOn: '2027-04-21' }, base)).toBeLessThan(0);
    expect(compareVisited({ ...base, id: 'b' }, base)).toBeGreaterThan(0);
  });
});
