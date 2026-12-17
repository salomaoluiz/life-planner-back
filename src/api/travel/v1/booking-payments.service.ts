import { Injectable } from '@nestjs/common';

import {
  BookingPaymentLine,
  FindBookingPaymentRowsUseCase,
} from '@finance/application/use-case/FindBookingPaymentRowsUseCase';
import { OwnerAccess as FinanceOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { minorUnitFactor } from '@finance/domain/service/CurrencyMinorUnits';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripBookingPaymentState, TripBookingStatus } from '@travel/domain/enum';
import {
  BookingPaymentSummary,
  rowValueInBooking,
  summarizePayments,
} from '@travel/domain/service/BookingPayments';

export interface BookingMoney {
  // The BRL counterpart of the booking figures at today's rate; `approx` when a rate was used.
  approx: boolean;
  leftToPayBrl: number;
  paidBrl: number;
  totalBrl: number;
}
export interface BookingPaymentsView {
  lines: PaymentLineView[];
  summary: BookingPaymentSummary;
}
export type PaymentBooking = Pick<TripBookingEntity, 'currency' | 'id' | 'status' | 'totalAmount'>;
export interface PaymentLineView extends BookingPaymentLine {
  approx: boolean;
  valueInBooking: number;
}
export type PaymentTrip = Pick<TripEntity, 'endDate' | 'id' | 'owner' | 'ownerId' | 'startDate'>;

function rateKey(currency: string, date: string): string {
  return `${currency}|${date}`;
}

// Spec 151 FR 14: reads the rows linked to the bookings of a trip (finance, one read) and the rates (investment, one
// batched read), converts every row to the currency of its booking and sums with the pure `BookingPayments`.
@Injectable()
export class BookingPaymentsService {
  constructor(
    private readonly findBookingPaymentRowsUseCase: FindBookingPaymentRowsUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
  ) {}

  async compute(
    userId: string,
    accessibleOwners: (FinanceOwnerAccess & OwnerAccess)[],
    trip: PaymentTrip,
    bookings: PaymentBooking[],
    today: string,
  ): Promise<{
    money: Map<string, BookingMoney>;
    payments: Map<string, BookingPaymentsView>;
  }> {
    const payments = new Map<string, BookingPaymentsView>();
    const money = new Map<string, BookingMoney>();

    if (trip.startDate === undefined || trip.endDate === undefined) {
      throw tripRefusal('TRIP_IS_IDEA', 'This trip is an idea and has no dates yet');
    }
    if (bookings.length === 0) {
      return { money, payments };
    }

    const startDate = trip.startDate;
    const endDate = trip.endDate;
    const lines = await this.findBookingPaymentRowsUseCase.execute({
      accessibleOwners,
      actorUserId: userId,
      trip: {
        endDate,
        id: trip.id,
        owner: trip.owner,
        ownerId: trip.ownerId,
        startDate,
      },
    });
    const byBooking = new Map<string, BookingPaymentLine[]>();

    for (const line of lines) {
      byBooking.set(line.bookingId, [...(byBooking.get(line.bookingId) ?? []), line]);
    }
    const needs = new Map<string, { currency: string; date: string }>();

    for (const booking of bookings) {
      const currency = booking.currency;

      if (currency !== null && currency !== 'BRL') {
        needs.set(rateKey(currency, today), { currency, date: today });
      }
      for (const line of byBooking.get(booking.id) ?? []) {
        if (line.currency !== 'BRL' && line.currency !== currency) {
          needs.set(rateKey(line.currency, line.date), {
            currency: line.currency,
            date: line.date,
          });
        }
        if (currency !== null && currency !== 'BRL' && line.currency !== currency) {
          needs.set(rateKey(currency, line.date), { currency, date: line.date });
        }
      }
    }

    const rates = new Map(
      (await this.getFxRatesOnOrBeforeUseCase.execute({ needs: [...needs.values()] })).map(
        (rate) => [rateKey(rate.currency, rate.date), Number(rate.rate)],
      ),
    );

    for (const booking of bookings) {
      const currency = booking.currency ?? 'BRL';
      const views: PaymentLineView[] = (byBooking.get(booking.id) ?? []).map((line) => {
        const converted = rowValueInBooking(
          {
            currency: line.currency,
            originalAmount: line.original?.amount ?? null,
            originalCurrency: line.original?.currency ?? null,
            value: line.value,
          },
          currency,
          {
            factorOf: minorUnitFactor,
            rateOf: (code) => rates.get(rateKey(code, line.date)) ?? null,
          },
        );

        return { ...line, approx: converted.approx, valueInBooking: converted.value };
      });
      const summary = summarizePayments(
        views.map((view) => ({
          approx: view.approx,
          state:
            view.state === 'PAID'
              ? TripBookingPaymentState.PAID
              : TripBookingPaymentState.SCHEDULED,
          value: view.valueInBooking,
        })),
        booking.totalAmount,
      );

      payments.set(booking.id, { lines: views, summary });
      money.set(
        booking.id,
        this.toBrl(booking, summary, rates.get(rateKey(currency, today)) ?? null),
      );
    }

    return { money, payments };
  }

  // Cancelled bookings keep their Paid figure but have no Left to pay (FR 14).
  leftToPayOf(booking: PaymentBooking, summary: BookingPaymentSummary): number | undefined {
    return booking.status === TripBookingStatus.CANCELLED || summary.leftToPay === null
      ? undefined
      : summary.leftToPay;
  }

  private toBrl(
    booking: PaymentBooking,
    summary: BookingPaymentSummary,
    rate: null | number,
  ): BookingMoney {
    const currency = booking.currency ?? 'BRL';
    function convert(value: number): number {
      if (currency === 'BRL' || rate === null) {
        return value;
      }

      return Math.round((value / minorUnitFactor(currency)) * rate * 100);
    }

    return {
      approx: currency !== 'BRL',
      leftToPayBrl: convert(Math.max(summary.leftToPay ?? 0, 0)),
      paidBrl: convert(summary.paid),
      totalBrl: convert(booking.totalAmount ?? 0),
    };
  }
}
