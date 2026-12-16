// Spec 162: an account marked as a wallet of a trip (the account must be in the trip currency).
export interface TripWalletEntity {
  accountId: string;
  createdAt: Date;
  id: string;
  // Spec 163 FR 17: the owner kept the leftover for the next trip (it leaves the closing pending list).
  leftoverKeptAt: Date | null;
  markedBy: null | string;
  // BRL per unit of the trip currency, 6 places; null = computed from the stored rates (FR 9).
  openingRate: null | string;
  tripId: string;
}
// Spec 162 FR 16-18: the optional plan "take N in the trip currency" with the rate alert.
export interface TripCurrencyPlanEntity {
  alertLastSentOn: null | string;
  alertRate: null | string;
  currency: string;
  // Minor units of `currency`.
  targetAmount: number;
  tripId: string;
  updatedAt: Date;
}
export interface TripCurrencyPlanInput {
  alertRate: null | string;
  currency: string;
  target: number;
}
// What the alert tick reads: an active plan with its alert and the trip travelers that may receive it.
export interface TripFxAlertCandidate {
  alertLastSentOn: null | string;
  alertRate: string;
  currency: string;
  endDate: string;
  owner: string;
  ownerId: string;
  startDate: string;
  targetAmount: number;
  tripId: string;
  tripName: string;
  // Member travelers who did not mute the trip notices (157).
  userIds: string[];
}
