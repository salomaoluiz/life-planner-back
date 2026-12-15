import {
  TripShareDefaultRule,
  TripShareMode,
  TripShareState,
  TripShareTargetKind,
} from '@travel/domain/enum';

// Spec 159. Dates are ISO days; money is BRL cents unless a field says otherwise.
export interface GuestExpenseEntity {
  amount: number;
  amountBrl: number;
  categoryId: null | string;
  currency: string;
  date: string;
  description: string;
  fxRate: null | string;
  fxRateSource: null | string;
  id: string;
  notes: null | string;
  paidByTravelerId: string;
  tripId: string;
}
export interface GuestExpenseInput {
  amount: number;
  amountBrl: number;
  categoryId: null | string;
  currency: string;
  date: string;
  description: string;
  fxRate: null | string;
  fxRateSource: null | string;
  notes: null | string;
  paidByTravelerId: string;
}
export interface SharePersonEntity {
  amount: null | number;
  travelerId: string;
  weight: null | number;
}
export interface ShareTargetRef {
  id: string;
  kind: TripShareTargetKind;
}
export interface StoredSplitGroup {
  id: string;
  name: string;
  position: number;
  travelerIds: string[];
}
export interface TripShareEntity {
  id: string;
  mode: null | TripShareMode;
  people: SharePersonEntity[];
  state: TripShareState;
  target: ShareTargetRef;
  tripId: string;
}
export interface TripShareInput {
  mode: null | TripShareMode;
  people: SharePersonEntity[];
  state: TripShareState;
  target: ShareTargetRef;
}
export interface TripSplitSettingsEntity {
  defaultRule: TripShareDefaultRule;
  enabled: boolean;
}
// Travelers who are in a share or paid a guest expense (FR 27).
export interface TravelerSplitUsage {
  paidCount: number;
  shareCount: number;
  travelerId: string;
}
