import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { NoticeBooking, NoticeTrip } from '@travel/domain/entity/TripNoticeEntity';
import { TripBookingKind, TripBookingStatus, TripStatus } from '@travel/domain/enum';

import { reminderCandidatesOf, summaryItemsOf } from './index';

const trip: NoticeTrip = {
  destinations: [],
  endDate: '2027-02-20',
  id: 'trip-1',
  name: 'Portugal',
  owner: OwnerType.USER,
  ownerId: 'u1',
  startDate: '2027-02-10',
  status: TripStatus.PLANNING,
  travelers: [
    { id: 't1', muted: false, travelModeOff: false, userId: 'u1' },
    { id: 't2', muted: false, travelModeOff: false, userId: 'u2' },
  ],
};
const flight: NoticeBooking = {
  allTravelers: false,
  confirmationCode: 'ABC123',
  currency: null,
  endDate: null,
  endTime: null,
  fromPlace: 'GRU',
  id: 'b1',
  kind: TripBookingKind.FLIGHT,
  payAtProperty: false,
  startDate: '2027-02-10',
  startTime: '20:10',
  status: TripBookingStatus.CONFIRMED,
  title: 'TAP 123',
  toPlace: 'LIS',
  totalAmount: null,
  travelerIds: ['t1'],
  tripId: 'trip-1',
};

describe('summaryItemsOf', () => {
  it('SHOULD give the start suggestion to every member and the flight line to its travelers only', () => {
    const items = summaryItemsOf({
      bookings: [flight],
      checklist: [],
      leftToPay: new Map(),
      today: '2027-02-10',
      trip,
    });

    expect(items.find((item) => item.type === 'TRAVEL_STATUS')?.userIds).toEqual(['u1', 'u2']);
    expect(items.find((item) => item.type === 'TRAVEL_BOOKING')).toMatchObject({
      eventLocal: '2027-02-10T20:10',
      state: 'DUE_TODAY',
      userIds: ['u1'],
    });
  });

  it('SHOULD say nothing for a muted traveler, and nothing when everybody muted', () => {
    const muted = {
      ...trip,
      travelers: trip.travelers.map((t) => ({ ...t, muted: t.userId === 'u1' })),
    };
    const all = { ...trip, travelers: trip.travelers.map((t) => ({ ...t, muted: true })) };
    const params = { bookings: [flight], checklist: [], leftToPay: new Map(), today: '2027-02-10' };

    expect(summaryItemsOf({ ...params, trip: muted }).flatMap((i) => i.userIds)).not.toContain(
      'u1',
    );
    expect(summaryItemsOf({ ...params, trip: all })).toEqual([]);
  });

  it('SHOULD list a hotel to book and one line of checklist per responsible', () => {
    const hotel = {
      ...flight,
      id: 'b2',
      kind: TripBookingKind.LODGING,
      status: TripBookingStatus.TO_BOOK,
      title: 'Hotel',
    };
    const items = summaryItemsOf({
      bookings: [hotel],
      checklist: [
        {
          daysBefore: 10,
          doneAt: null,
          id: 'c1',
          title: 'Bank',
          travelerId: 't2',
          tripId: 'trip-1',
        },
      ],
      leftToPay: new Map(),
      today: '2027-02-05',
      trip,
    });
    const prep = items.filter((item) => item.type === 'TRAVEL_PREPARATION');

    expect(prep.find((item) => item.offsetKey === 'TO_BOOK')?.userIds).toEqual(['u1']);
    expect(prep.find((item) => item.offsetKey === 'CHECKLIST')).toMatchObject({
      labels: ['Bank'],
      state: 'OVERDUE',
      userIds: ['u2'],
    });
  });
});

describe('reminderCandidatesOf', () => {
  it('SHOULD plan the flight reminders for the booking travelers with route and code', () => {
    const candidates = reminderCandidatesOf(trip, [flight]);

    expect(candidates.map((c) => c.offsetKey)).toEqual(['FLIGHT_24H', 'FLIGHT_3H']);
    expect(candidates[0]).toMatchObject({ code: 'ABC123', place: 'GRU → LIS', userIds: ['u1'] });
  });
});
