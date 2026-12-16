import { Inject } from '@nestjs/common';

import { FxRateEntry } from '@finance/application/dto/TripLink';
import { toBrl } from '@finance/application/service/TripDetailRow';
import { TripWalletValuation } from '@finance/domain/entity/TripLink';
import { TransactionType } from '@finance/domain/enum';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { BookingPaymentState, bookingPaymentState } from '@finance/domain/service/BookingLinkRules';
import { FxNeed, isOutsideTotal, walletRateOf } from '@finance/domain/service/TripTotals';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetTripPaidExpenseInput {
  // Spec 161 FR 9: each cutoff is a `YYYY-MM-DD`; the result sums the paid rows dated on or before it.
  cutoffs: string[];
  resolveRates?: (needs: FxNeed[]) => Promise<FxRateEntry[]>;
  tripId: string;
  // Spec 162 FR 12: wallet rows count at the wallet average; purchase fee rows are outside.
  wallet?: TripWalletValuation;
}
export interface TripPaidExpense {
  // Rows in another currency with no stored rate (they count 0).
  approxMissing: number;
  // BRL cents per cutoff.
  paidByCutoff: Record<string, number>;
}

// Spec 161 FR 9: what the trip already paid, from the 144 rows with the same rules as `TripTotals` (transfer sides
// out, refunds subtract, another currency by its BRL approximation) but only the paid ones: unpaid account rows,
// projections, future card purchases of open invoices count as scheduled and never here. ONE read of the rows and
// one batched rate read, only when a row is in another currency.
export class GetTripPaidExpenseUseCase implements UseCaseWithParams<
  GetTripPaidExpenseInput,
  TripPaidExpense
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: GetTripPaidExpenseInput): Promise<TripPaidExpense> {
    const rows = (await this.tripRepository.findRows(params.tripId)).filter(
      (row) =>
        !isOutsideTotal(row, params.wallet) &&
        !row.projected &&
        bookingPaymentState(row) === BookingPaymentState.PAID,
    );
    const needs = new Map<string, FxNeed>();

    for (const row of rows) {
      if (row.currency !== 'BRL' && !row.local?.fxRate && !walletRateOf(row, params.wallet)) {
        needs.set(`${row.currency}|${row.date}`, { currency: row.currency, date: row.date });
      }
    }

    const found =
      needs.size > 0 && params.resolveRates ? await params.resolveRates([...needs.values()]) : [];
    const rates = new Map(found.map((entry) => [`${entry.currency}|${entry.date}`, entry.rate]));
    const paidByCutoff: Record<string, number> = Object.fromEntries(
      params.cutoffs.map((cutoff) => [cutoff, 0]),
    );
    let approxMissing = 0;

    for (const row of rows) {
      const rate =
        walletRateOf(row, params.wallet) ??
        row.local?.fxRate ??
        rates.get(`${row.currency}|${row.date}`) ??
        null;
      const brl = toBrl(row.value, row.currency, rate);

      if (brl === null) {
        approxMissing += 1;
        continue;
      }

      const signed = row.type === TransactionType.EXPENSE ? brl : -brl;

      for (const cutoff of params.cutoffs) {
        if (row.date <= cutoff) {
          paidByCutoff[cutoff] += signed;
        }
      }
    }

    return { approxMissing, paidByCutoff };
  }
}
