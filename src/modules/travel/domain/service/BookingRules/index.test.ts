import { TripBookingKind } from '@travel/domain/enum';
import {
  areBookingDatesValid,
  isBookingCurrencyValid,
  isHttpUrl,
  suggestTitle,
  unusedFields,
} from '@travel/domain/service/BookingRules';

describe('BookingRules', () => {
  it('rejects fields a type does not use', () => {
    expect(unusedFields(TripBookingKind.LODGING, { flightNumber: 'TP 88' })).toEqual([
      'flightNumber',
    ]);
    expect(
      unusedFields(TripBookingKind.FLIGHT, { flightNumber: 'TP 88', fromPlace: 'GRU' }),
    ).toEqual([]);
    expect(unusedFields(TripBookingKind.ACTIVITY, { endDate: '2027-04-15' })).toEqual(['end']);
    expect(unusedFields(TripBookingKind.INSURANCE, { startTime: '10:00' })).toEqual(['time']);
  });

  it('validates the end after the start', () => {
    const base = { endDate: null, endTime: null, startDate: '2027-04-14', startTime: null };

    expect(areBookingDatesValid(TripBookingKind.FLIGHT, base)).toBe(true);
    expect(areBookingDatesValid(TripBookingKind.LODGING, base)).toBe(false);
    expect(areBookingDatesValid(TripBookingKind.LODGING, { ...base, endDate: '2027-04-17' })).toBe(
      true,
    );
    expect(areBookingDatesValid(TripBookingKind.FLIGHT, { ...base, endDate: '2027-04-13' })).toBe(
      false,
    );
    expect(
      areBookingDatesValid(TripBookingKind.FLIGHT, {
        endDate: '2027-04-14',
        endTime: '09:00',
        startDate: '2027-04-14',
        startTime: '10:00',
      }),
    ).toBe(false);
    expect(
      areBookingDatesValid(TripBookingKind.FLIGHT, {
        endDate: '2027-04-14',
        endTime: '09:00',
        startDate: '2027-04-14',
        startTime: null,
      }),
    ).toBe(true);
    expect(areBookingDatesValid(TripBookingKind.FLIGHT, { ...base, endTime: '09:00' })).toBe(false);
  });

  it('accepts only http(s) links and BRL or the trip currency', () => {
    expect(isHttpUrl('https://example.com/x')).toBe(true);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('not a url')).toBe(false);
    expect(isBookingCurrencyValid('BRL', 'EUR')).toBe(true);
    expect(isBookingCurrencyValid('EUR', 'EUR')).toBe(true);
    expect(isBookingCurrencyValid('USD', 'EUR')).toBe(false);
    expect(isBookingCurrencyValid('USD', null)).toBe(false);
  });

  it('suggests titles per type', () => {
    expect(
      suggestTitle({
        flightNumber: 'TP 88',
        fromPlace: 'GRU',
        kind: TripBookingKind.FLIGHT,
        supplier: 'TAP',
        toPlace: 'LIS',
      }),
    ).toBe('GRU → LIS · TP 88');
    expect(
      suggestTitle({
        flightNumber: null,
        fromPlace: null,
        kind: TripBookingKind.LODGING,
        supplier: 'Hotel Alfama',
        toPlace: null,
      }),
    ).toBe('Hotel Alfama');
  });
});
