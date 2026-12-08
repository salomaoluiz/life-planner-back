import { TripBookingStatus } from '@travel/domain/enum';
import { previewBookings, sortBookings } from '@travel/domain/service/BookingOrder';

function make(
  id: string,
  startDate: string,
  startTime: null | string,
  status = TripBookingStatus.CONFIRMED,
) {
  return { id, startDate, startTime, status };
}

describe('BookingOrder', () => {
  it('sorts by date, timed before untimed', () => {
    const sorted = sortBookings([
      make('c', '2027-04-14', null),
      make('b', '2027-04-14', '09:00'),
      make('a', '2027-04-13', null),
    ]);

    expect(sorted.map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('previews per trip status', () => {
    const list = [
      make('x', '2027-04-14', null),
      make('y', '2027-04-20', null, TripBookingStatus.TO_BOOK),
    ];

    expect(previewBookings(list, 'PLANNING', '2027-04-01', 3).map((item) => item.id)).toEqual([
      'y',
      'x',
    ]);
    expect(previewBookings(list, 'IN_PROGRESS', '2027-04-15', 3).map((item) => item.id)).toEqual([
      'y',
    ]);
    expect(previewBookings(list, 'DONE', '2027-04-15', 3)).toEqual([]);
  });
});
