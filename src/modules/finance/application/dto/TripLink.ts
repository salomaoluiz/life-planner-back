import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  TripGroupRef,
  TripGroupType,
  TripUnlinkScope,
  TripWalletValuation,
} from '@finance/domain/entity/TripLink';
import { FxNeed } from '@finance/domain/service/TripTotals';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// The trip the caller already authorized (readable, owner checks done by travel's AssertTripLinkableUseCase).
export interface FindTripLinkCandidatesInput extends TripLinkBaseInput {
  cursor?: string;
  from?: string;
  q?: string;
  source: 'ALL' | 'FAMILY' | 'PERSONAL';
  to?: string;
}
// Spec 145: one batched read of the exchange rates the rows in another currency need (the API wires it to the module
// that owns the stored rates); only called when such rows exist.
export interface FindTripRowsInput extends TripLinkBaseInput {
  // Spec 147: the budget read also returns the spent amounts per category and day.
  byDate?: boolean;
  // Spec 151: only the items of this booking, or `NONE` for the ones without booking.
  bookingId?: string;
  // Spec 147 FR 18: only the items dated this day.
  date?: string;
  // Spec 148: the budget read also returns every effective row in BRL (report).
  detail?: boolean;
  // Spec 148 FR 20: only the items dated before, inside or after the trip dates.
  phase?: 'AFTER' | 'BEFORE' | 'DURING';
  // Spec 146: only the rows of these categories, or every row but those of `excludeCategoryIds` (never both).
  categoryIds?: string[];
  cursor?: string;
  excludeCategoryIds?: string[];
  // Spec 145 rule 22: only the rows with an estimated amount (the totals still read every row).
  estimatedOnly?: boolean;
  resolveRates?: (needs: FxNeed[]) => Promise<FxRateEntry[]>;
  today: string;
  // Spec 162 FR 12, 14, 15: average cost of the trip wallets and the purchase transfers whose fee row is outside.
  wallet?: TripWalletValuation;
}
export interface FxRateEntry extends FxNeed {
  rate: string;
}
export interface LinkRowsToTripInput extends TripLinkBaseInput {
  items: TripGroupRef[];
}
export interface TripLinkBaseInput {
  accessibleOwners: OwnerAccess[];
  actorUserId: string;
  trip: TripLinkTripInput;
}
export interface TripLinkTripInput {
  endDate: string;
  id: string;
  owner: OwnerType;
  ownerId: string;
  startDate: string;
}
export interface UnlinkRowsFromTripInput extends TripLinkBaseInput {
  rowId: string;
  scope?: TripUnlinkScope;
}

// Spec 151: the booking of the trip a link, unlink or payment read is about.
export interface BookingLinkBaseInput extends TripLinkBaseInput {
  bookingId: string;
}
export interface FindBookingLinkCandidatesInput extends FindTripLinkCandidatesInput {
  bookingId: string;
}
export interface LinkRowsToBookingInput extends BookingLinkBaseInput {
  items: TripGroupRef[];
}
export interface UnlinkRowsFromBookingInput extends BookingLinkBaseInput {
  groupId: string;
  groupType: TripGroupType;
}
