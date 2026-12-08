import { TripItineraryItemKind } from '@travel/domain/enum';

import {
  isDayEmpty,
  isDayFull,
  isDayInRange,
  isKindConsistent,
  isTime,
  isTimeRangeValid,
  isTripFull,
} from './index';

describe('ItineraryRules', () => {
  it('SHOULD validate HH:mm in 24 h', () => {
    expect(isTime('00:00')).toBe(true);
    expect(isTime('23:59')).toBe(true);
    expect(isTime('24:00')).toBe(false);
    expect(isTime('9:00')).toBe(false);
  });

  it('SHOULD need a start for an end and an end later than the start', () => {
    expect(isTimeRangeValid(null, null)).toBe(true);
    expect(isTimeRangeValid('09:00', null)).toBe(true);
    expect(isTimeRangeValid('09:00', '10:00')).toBe(true);
    expect(isTimeRangeValid('09:00', '09:00')).toBe(false);
    expect(isTimeRangeValid(null, '10:00')).toBe(false);
    expect(isTimeRangeValid('25:00', null)).toBe(false);
  });

  it('SHOULD tie place to PLACE and title to NOTE', () => {
    expect(isKindConsistent({ kind: TripItineraryItemKind.PLACE, placeId: 'p', title: null })).toBe(
      true,
    );
    expect(isKindConsistent({ kind: TripItineraryItemKind.PLACE, placeId: 'p', title: 'x' })).toBe(
      false,
    );
    expect(isKindConsistent({ kind: TripItineraryItemKind.NOTE, placeId: null, title: 'x' })).toBe(
      true,
    );
    expect(isKindConsistent({ kind: TripItineraryItemKind.NOTE, placeId: null, title: null })).toBe(
      false,
    );
  });

  it('SHOULD check the day range and the limits', () => {
    expect(isDayInRange('2027-04-14', '2027-04-14', '2027-04-22')).toBe(true);
    expect(isDayInRange('2027-04-23', '2027-04-14', '2027-04-22')).toBe(false);
    expect(isDayFull(39)).toBe(false);
    expect(isDayFull(40)).toBe(true);
    expect(isTripFull(599)).toBe(false);
    expect(isTripFull(600)).toBe(true);
  });

  it('SHOULD see a day without city and title as empty', () => {
    expect(isDayEmpty({ destinationId: null, title: null })).toBe(true);
    expect(isDayEmpty({ destinationId: 'd', title: null })).toBe(false);
  });
});
