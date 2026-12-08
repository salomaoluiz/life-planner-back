import { Inject } from '@nestjs/common';

import { TripLinkBaseInput } from '@finance/application/dto/TripLink';
import { TripGroupRef, TripRow } from '@finance/domain/entity/TripLink';
import { IFinanceTripRepository } from '@finance/domain/repository';
import {
  BookingPaymentState,
  bookingPaymentState,
  groupOfRow,
  signedBookingValue,
} from '@finance/domain/service/BookingLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface BookingPaymentLine extends TripGroupRef {
  bookingId: string;
  currency: string;
  date: string;
  description: string;
  installmentCount: null | number;
  original: { amount: number; currency: string } | null;
  owner: TripRow['owner'];
  ownerId: string;
  projected: boolean;
  // The personal row of another member: shown read only.
  readOnly: boolean;
  rowId: string;
  state: BookingPaymentState;
  // Expense positive, income negative, in the minor units of `currency`.
  value: number;
}

// Spec 151 FR 14: the rows linked to the bookings of the trip, one read (the trip rows), already classified paid or
// scheduled. The API converts them to the booking currency and sums them with the pure travel `BookingPayments`.
export class FindBookingPaymentRowsUseCase implements UseCaseWithParams<
  TripLinkBaseInput,
  BookingPaymentLine[]
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: TripLinkBaseInput): Promise<BookingPaymentLine[]> {
    const rows = await this.tripRepository.findRows(params.trip.id);
    return rows.flatMap((row) => {
      if (row.bookingId === null) {
        return [];
      }

      return [
        {
          ...groupOfRow(row),
          bookingId: row.bookingId,
          currency: row.currency,
          date: row.date,
          description: row.splitDescription ?? row.description,
          installmentCount: row.installmentCount,
          original: row.local
            ? { amount: row.local.originalAmount, currency: row.local.originalCurrency }
            : null,
          owner: row.owner,
          ownerId: row.ownerId,
          projected: row.projected,
          readOnly: row.owner === OwnerType.USER && row.ownerId !== params.actorUserId,
          rowId: row.id,
          state: bookingPaymentState(row),
          value: signedBookingValue(row),
        },
      ];
    });
  }
}
