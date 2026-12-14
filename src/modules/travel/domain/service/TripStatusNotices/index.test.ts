import { TripStatus } from '@travel/domain/enum';

import { statusNotice } from './index';

const trip = { endDate: '2027-02-20', startDate: '2027-02-10', status: TripStatus.PLANNING };

describe('statusNotice', () => {
  it('SHOULD suggest Start on the start date of a PLANNING trip', () => {
    expect(statusNotice(trip, '2027-02-10')).toBe('START');
    expect(statusNotice(trip, '2027-02-11')).toBeNull();
  });

  it('SHOULD suggest Complete the day after the end of an IN_PROGRESS trip', () => {
    const going = { ...trip, status: TripStatus.IN_PROGRESS };

    expect(statusNotice(going, '2027-02-21')).toBe('END');
    expect(statusNotice(going, '2027-02-20')).toBeNull();
    expect(statusNotice({ ...trip, status: TripStatus.DONE }, '2027-02-21')).toBeNull();
  });
});
