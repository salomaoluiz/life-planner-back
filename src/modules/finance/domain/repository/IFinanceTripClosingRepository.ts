import {
  ConfirmedAmount,
  ConfirmRow,
  ConfirmWrite,
  EstimatedInvoiceNotice,
  EstimatedRow,
  UnpaidTripRow,
} from '@finance/domain/entity/TripClosing';

export type IFinanceTripClosingRepository = {
  // Spec 163 FR 11: all or nothing in one transaction (cards locked in id order, rows in id order, ledger deltas summed,
  // invoice totals refreshed once). Throws 422 `CONFIRM_ITEMS_INVALID { errors }` for what is only known under the locks.
  confirmAmounts(items: ConfirmWrite[]): Promise<ConfirmedAmount[]>;
  // Estimated rows of the trip, every owner (the caller filters what the user can read), ONE read.
  countEstimatedRows(tripId: string): Promise<number>;
  findConfirmRows(ids: string[]): Promise<ConfirmRow[]>;
  // Estimated card rows of trips whose invoice is not paid, ONE grouped read for the users of a notification run.
  findEstimatedInvoiceNotices(userIds: string[]): Promise<EstimatedInvoiceNotice[]>;
  findEstimatedRows(tripId: string): Promise<EstimatedRow[]>;
  // Trip account rows with `paid = false`, not projected, dated on or before `today` (the caller filters by owner).
  findUnpaidRows(
    tripId: string,
    today: string,
  ): Promise<({ owner: string; ownerId: string } & UnpaidTripRow)[]>;
  // Σ iof_amount of the trip rows of the given owners.
  sumIof(tripId: string, owners: { owner: string; ownerId: string }[]): Promise<number>;
};
