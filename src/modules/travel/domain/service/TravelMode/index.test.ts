import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { isMemberTraveler, travelModeOf } from './index';

const inProgress = tripFixture({ status: TripStatus.IN_PROGRESS });

describe('travelModeOf (spec 145 FR 1, 2, 8)', () => {
  it('SHOULD be available and enabled for a member traveler of a trip in progress', () => {
    expect(travelModeOf(inProgress, 'user-1', false)).toEqual({ available: true, enabled: true });
  });

  it('SHOULD be enabled false WHEN the traveler turned it off, and stay available', () => {
    const off = tripFixture({
      status: TripStatus.IN_PROGRESS,
      travelers: [{ ...inProgress.travelers[0], travelModeOff: true }],
    });

    expect(travelModeOf(off, 'user-1', false)).toEqual({ available: true, enabled: false });
  });

  it.each([TripStatus.PLANNING, TripStatus.DONE, TripStatus.CANCELLED])(
    'SHOULD not be available WHEN the trip is %s (the stored flag stays)',
    (status) => {
      expect(travelModeOf(tripFixture({ status }), 'user-1', false)).toEqual({
        available: false,
        enabled: false,
      });
    },
  );

  it('SHOULD not be available for a guest, a stranger or an archived family', () => {
    expect(travelModeOf(inProgress, 'user-9', false).available).toBe(false);
    expect(travelModeOf(inProgress, 'user-1', true).available).toBe(false);
    expect(isMemberTraveler(inProgress, 'user-1')).toBe(true);
    expect(isMemberTraveler(inProgress, 'user-9')).toBe(false);
  });
});
