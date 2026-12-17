import { TripStatus } from '@travel/domain/enum';

import { isClosingAvailable, pendingItems, pendingSentence, shouldBeClosed } from './index';

describe('TripClosing', () => {
  it('opens on the last day of the trip, for a DONE trip, never for CANCELLED or IDEA', () => {
    const base = { endDate: '2027-03-10', status: TripStatus.IN_PROGRESS, today: '2027-03-09' };

    expect(isClosingAvailable(base)).toBe(false);
    expect(isClosingAvailable({ ...base, today: '2027-03-10' })).toBe(true);
    expect(isClosingAvailable({ ...base, status: TripStatus.DONE })).toBe(true);
    expect(isClosingAvailable({ ...base, status: TripStatus.CANCELLED, today: '2028-01-01' })).toBe(
      false,
    );
    expect(isClosingAvailable({ ...base, status: TripStatus.IDEA, today: '2028-01-01' })).toBe(
      false,
    );
  });

  it('lists the non-empty pending kinds in order', () => {
    const items = pendingItems({
      bookingsLeftToPay: 1,
      estimates: 8,
      leftovers: 0,
      settlementsPending: true,
      unpaid: 1,
    });

    expect(items).toEqual([
      { count: 8, kind: 'ESTIMATES' },
      { count: 1, kind: 'BOOKINGS' },
      { count: 1, kind: 'SETTLEMENTS' },
      { count: 1, kind: 'UNPAID' },
    ]);
    expect(pendingSentence(items).count).toBe(4);
  });

  it('closes only a DONE trip with nothing pending', () => {
    expect(shouldBeClosed({ pendingTotal: 0, status: TripStatus.DONE })).toBe(true);
    expect(shouldBeClosed({ pendingTotal: 1, status: TripStatus.DONE })).toBe(false);
    expect(shouldBeClosed({ pendingTotal: 0, status: TripStatus.IN_PROGRESS })).toBe(false);
  });
});
