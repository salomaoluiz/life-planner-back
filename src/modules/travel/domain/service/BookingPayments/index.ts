import { TripBookingPaymentState } from '@travel/domain/enum';

// Spec 151 FR 14: one linked row already expressed in the booking currency (expense positive, income negative).
export interface BookingPaymentRow {
  approx: boolean;
  state: TripBookingPaymentState;
  value: number;
}
export interface BookingPaymentSummary {
  approx: boolean;
  count: number;
  // null when the booking has no total.
  leftToPay: null | number;
  paid: number;
  scheduled: number;
}

export function summarizePayments(
  rows: BookingPaymentRow[],
  total: null | number,
): BookingPaymentSummary {
  function sum(state: TripBookingPaymentState): number {
    return rows.filter((row) => row.state === state).reduce((acc, row) => acc + row.value, 0);
  }
  const paid = sum(TripBookingPaymentState.PAID);
  const scheduled = sum(TripBookingPaymentState.SCHEDULED);

  return {
    approx: rows.some((row) => row.approx),
    count: rows.length,
    leftToPay: total === null ? null : total - paid - scheduled,
    paid,
    scheduled,
  };
}

// What the conversion needs: the minor-unit factor of a currency and "1 <currency> in BRL" on the day of the row.
export interface BookingRates {
  factorOf(currency: string): number;
  rateOf(currency: string): null | number;
}
export interface BookingRowAmount {
  currency: string;
  originalAmount: null | number;
  originalCurrency: null | string;
  // Minor units of `currency`.
  value: number;
}

// BRL cents to the minor units of `currency` at `rate` (BRL per unit).
export function brlToBookingCurrency(brlCents: number, rate: number, factor: number): number {
  return Math.round((brlCents / 100 / rate) * factor);
}

function toBrlCents(row: BookingRowAmount, rates: BookingRates): null | number {
  if (row.currency === 'BRL') {
    return row.value;
  }

  const rate = rates.rateOf(row.currency);

  return rate === null ? null : Math.round((row.value / rates.factorOf(row.currency)) * rate * 100);
}

// FR 14: a row in the booking currency adds its own amount (its value, or the amount typed in that currency on a BRL
// row); any other row is converted through BRL and marked approximate. A row with no usable rate counts 0 and is marked.
export function rowValueInBooking(
  row: BookingRowAmount,
  bookingCurrency: string,
  rates: BookingRates,
): { approx: boolean; value: number } {
  if (row.currency === bookingCurrency) {
    return { approx: false, value: row.value };
  }
  if (row.originalCurrency === bookingCurrency && row.originalAmount !== null) {
    return { approx: false, value: row.originalAmount };
  }

  const brl = toBrlCents(row, rates);

  if (brl === null) {
    return { approx: true, value: 0 };
  }
  if (bookingCurrency === 'BRL') {
    return { approx: true, value: brl };
  }

  const rate = rates.rateOf(bookingCurrency);

  return rate === null
    ? { approx: true, value: 0 }
    : { approx: true, value: brlToBookingCurrency(brl, rate, rates.factorOf(bookingCurrency)) };
}

// FR 14 trip level: the sum of the positive Left to pay (already in BRL) of non-cancelled bookings.
export function sumLeftToPay(values: (null | number)[]): number {
  return values.reduce<number>((acc, value) => acc + (value !== null && value > 0 ? value : 0), 0);
}
