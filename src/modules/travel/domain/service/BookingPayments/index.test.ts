import { TripBookingPaymentState } from '@travel/domain/enum';
import {
  brlToBookingCurrency,
  rowValueInBooking,
  sumLeftToPay,
  summarizePayments,
} from '@travel/domain/service/BookingPayments';

describe('BookingPayments', () => {
  it('splits paid and scheduled and computes what is left', () => {
    const summary = summarizePayments(
      [
        { approx: false, state: TripBookingPaymentState.PAID, value: 228000 },
        { approx: false, state: TripBookingPaymentState.SCHEDULED, value: 10000 },
      ],
      342000,
    );

    expect(summary).toEqual({
      approx: false,
      count: 2,
      leftToPay: 104000,
      paid: 228000,
      scheduled: 10000,
    });
  });

  it('has no left to pay without a total and goes negative when overpaid', () => {
    expect(summarizePayments([], null).leftToPay).toBeNull();
    expect(
      summarizePayments([{ approx: true, state: TripBookingPaymentState.PAID, value: 500 }], 400),
    ).toMatchObject({ approx: true, leftToPay: -100 });
  });

  it('converts rows to the booking currency', () => {
    const rates = {
      factorOf: () => 100,
      rateOf: (currency: string) => (currency === 'EUR' ? 6 : null),
    };
    const brl = { currency: 'BRL', originalAmount: null, originalCurrency: null, value: 1800 };

    expect(rowValueInBooking(brl, 'BRL', rates)).toEqual({ approx: false, value: 1800 });
    expect(
      rowValueInBooking({ ...brl, originalAmount: 300, originalCurrency: 'EUR' }, 'EUR', rates),
    ).toEqual({ approx: false, value: 300 });
    expect(rowValueInBooking(brl, 'EUR', rates)).toEqual({ approx: true, value: 300 });
    expect(rowValueInBooking({ ...brl, currency: 'EUR', value: 300 }, 'BRL', rates)).toEqual({
      approx: true,
      value: 1800,
    });
    expect(rowValueInBooking({ ...brl, currency: 'USD' }, 'BRL', rates)).toEqual({
      approx: true,
      value: 0,
    });
    expect(brlToBookingCurrency(1800, 6, 100)).toBe(300);
  });

  it('sums only positive left to pay', () => {
    expect(sumLeftToPay([100, null, -50, 200])).toBe(300);
  });
});
