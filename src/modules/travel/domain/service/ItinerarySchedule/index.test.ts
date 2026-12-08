import { scheduledOn, toSchedulePlaceIds } from './index';

const items = [
  { day: '2027-04-16', placeId: 'a' },
  { day: '2027-04-15', placeId: 'a' },
  { day: '2027-04-15', placeId: 'a' },
  { day: '2027-04-30', placeId: 'b' },
  { day: '2027-04-15', placeId: null },
];

describe('ItinerarySchedule', () => {
  it('SHOULD list the distinct dates inside the trip ascending', () => {
    expect(scheduledOn('a', items, '2027-04-14', '2027-04-22')).toEqual([
      '2027-04-15',
      '2027-04-16',
    ]);
    expect(scheduledOn('b', items, '2027-04-14', '2027-04-22')).toEqual([]);
  });

  it('SHOULD leave to schedule the places without an item inside the dates', () => {
    expect(
      toSchedulePlaceIds(
        [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
        items,
        '2027-04-14',
        '2027-04-22',
      ),
    ).toEqual(['b', 'c']);
  });
});
