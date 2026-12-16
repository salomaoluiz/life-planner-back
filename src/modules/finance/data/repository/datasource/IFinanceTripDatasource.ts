import { OwnerType } from '@db/client';
import { FindTripCandidatesParams } from '@finance/domain/repository';

export interface IFinanceTripDatasource {
  countRows(tripId: string): Promise<number>;
  findCandidates(params: FindTripCandidatesParams): Promise<TripCandidateRecord[]>;
  findGroups(refs: TripLinkRefs[]): Promise<TripGroupRecord[]>;
  findPopularCategoryIds(params: PopularCategoriesParams): Promise<string[]>;
  findRowById(tripId: string, rowId: string): Promise<null | TripRowRecord>;
  findRows(tripId: string): Promise<TripRowRecord[]>;
  findRowsByTrips(tripIds: string[]): Promise<({ trip_id: string } & TripRowRecord)[]>;
  linkGroups(tripId: string, refs: TripLinkRefs[], bookingId?: string): Promise<null | number>;
  // Spec 151: clears the booking of a group (and its rows); the trip link stays.
  unlinkBookingGroup(bookingId: string, ref: TripLinkRefs): Promise<void>;
  unlinkRow(tripId: string, rowId: string, scope: string): Promise<boolean>;
  unlinkUserFromFamilyTrips(userId: string, familyId: string): Promise<number>;
}
export interface PopularCategoriesParams {
  excludeTripId: string;
  limit: number;
  owner: OwnerType;
  ownerId: string;
}
export interface TripCandidateRecord {
  currency: string;
  d: Date;
  description: string;
  frequency_interval: null | number;
  frequency_unit: null | string;
  group_id: string;
  group_type: string;
  installment_count: null | number;
  owner: OwnerType;
  owner_id: string;
  projected: boolean;
  source_name: null | string;
  value: number;
}
export interface TripGroupRecord {
  external_lock: boolean;
  group_id: string;
  group_type: string;
  owner: OwnerType;
  owner_id: string;
  stock_purchase: boolean;
  system_row: boolean;
  trip_booking_id: null | string;
  trip_id: null | string;
}
export interface TripLinkRefs {
  group_id: string;
  group_type: string;
}
export interface TripRowRecord {
  account: { name: string } | null;
  account_id: null | string;
  amount_estimated: boolean;
  category: { icon: string; icon_color: string; name: string; system_key: null | string };
  category_id: string;
  created_at: Date;
  credit_card: { title: string } | null;
  credit_card_id: null | string;
  currency: string;
  date: Date;
  description: string;
  fx_rate: { toFixed(digits: number): string } | null;
  fx_rate_source: null | string;
  id: string;
  installment_number: null | number;
  installment_plan: { installment_count: number } | null;
  installment_plan_id: null | string;
  occurrence_number: null | number;
  original_amount: null | number;
  original_currency: null | string;
  owner: OwnerType;
  owner_id: string;
  paid: boolean | null;
  projected: boolean;
  recurrence_id: null | string;
  split: { description: string } | null;
  split_id: null | string;
  transfer: { description: string } | null;
  transfer_id: null | string;
  trip_booking_id: null | string;
  type: 'EXPENSE' | 'INCOME';
  value: number;
}
