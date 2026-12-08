import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  TripGroupInfo,
  TripGroupRef,
  TripLinkCandidate,
  TripRow,
  TripUnlinkScope,
} from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface FindTripCandidatesParams {
  cursor?: string;
  from: string;
  limit: number;
  owners: OwnerAccess[];
  q?: string;
  to: string;
}
export type IFinanceTripRepository = {
  countRows(tripId: string): Promise<number>;
  // Candidates of "Bring existing": groups with no trip, newest first, `limit + 1` read.
  findCandidates(params: FindTripCandidatesParams): Promise<TripLinkCandidate[]>;
  findGroups(refs: TripGroupRef[]): Promise<TripGroupInfo[]>;
  // Spec 146 FR 13: category ids of the other trips of the owner, most used first.
  findPopularCategoryIds(params: {
    excludeTripId: string;
    limit: number;
    owner: OwnerType;
    ownerId: string;
  }): Promise<string[]>;
  findRowById(tripId: string, rowId: string): Promise<null | TripRow>;
  // Every row of the trip (scalars plus the names the list shows).
  findRows(tripId: string): Promise<TripRow[]>;
  // Spec 148: the rows of several trips in ONE read.
  findRowsByTrips(tripIds: string[]): Promise<{ row: TripRow; tripId: string }[]>;
  // Links every group (header and rows) to the trip in ONE transaction; returns the rows linked. `null` when a group
  // got a trip meanwhile (nothing written).
  linkGroups(tripId: string, refs: TripGroupRef[], bookingId?: string): Promise<null | number>;
  // Spec 151 FR 13: clears the booking of a group; the trip link stays.
  unlinkBookingGroup(bookingId: string, ref: TripGroupRef): Promise<void>;
  // Section 4 (P10): clears the links of the user's own rows to the trips of the family.
  unlinkUserFromFamilyTrips(userId: string, familyId: string): Promise<number>;
  // Rule 14: clears the row (or its group) from the trip; false when the row is not linked to it.
  unlinkRow(tripId: string, rowId: string, scope: TripUnlinkScope): Promise<boolean>;
};
