import { TripItineraryItemKind } from '@travel/domain/enum';

import { datesOf, dayNumber, outsideGroups, plannedCount, shiftDate, shiftDelta } from './index';

function item(id: string, day: string) {
  return {
    bookingEvent: null,
    bookingId: null,
    day,
    endTime: null,
    id,
    kind: TripItineraryItemKind.NOTE,
    notes: null,
    placeId: null,
    position: 0,
    startTime: null,
    title: id,
    tripId: 't',
  };
}

describe('ItineraryDays', () => {
  it('SHOULD list the dates inclusive and number the days', () => {
    expect(datesOf('2027-04-30', '2027-05-02')).toEqual(['2027-04-30', '2027-05-01', '2027-05-02']);
    expect(dayNumber('2027-04-14', '2027-04-16')).toBe(3);
  });

  it('SHOULD shift a date across a month end', () => {
    expect(shiftDate('2027-04-30', 2)).toBe('2027-05-02');
    expect(shiftDate('2027-05-02', -2)).toBe('2027-04-30');
  });

  it('SHOULD count the planned days inside the trip', () => {
    const dates = datesOf('2027-04-14', '2027-04-16');

    expect(
      plannedCount(dates, [
        item('a', '2027-04-14'),
        item('b', '2027-04-14'),
        item('c', '2027-04-23'),
      ]),
    ).toBe(1);
  });

  it('SHOULD group the items outside the dates by date', () => {
    const groups = outsideGroups(
      [
        item('a', '2027-04-23'),
        item('b', '2027-04-14'),
        item('c', '2027-04-12'),
        item('d', '2027-04-23'),
      ],
      '2027-04-14',
      '2027-04-22',
    );

    expect(groups.map((group) => [group.date, group.items.length])).toEqual([
      ['2027-04-12', 1],
      ['2027-04-23', 2],
    ]);
  });

  it('SHOULD give a shift delta only when the length is unchanged', () => {
    const before = { endDate: '2027-04-22', startDate: '2027-04-14' };

    expect(shiftDelta(before, { endDate: '2027-04-24', startDate: '2027-04-16' })).toBe(2);
    expect(shiftDelta(before, { endDate: '2027-04-20', startDate: '2027-04-14' })).toBeNull();
    expect(shiftDelta(before, before)).toBe(0);
  });
});
