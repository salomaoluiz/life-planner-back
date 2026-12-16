import {
  TripCurrencyPlanEntity,
  TripCurrencyPlanInput,
  TripFxAlertCandidate,
  TripWalletEntity,
} from '@travel/domain/entity/TripCurrencyEntity';

export interface ITripCurrencyRepository {
  countWallets(tripId: string): Promise<number>;
  deletePlan(tripId: string): Promise<boolean>;
  // Spec 162 FR 17: active plans with an alert (trip not CANCELLED/DONE and not started), ONE read.
  findActiveAlerts(today: string): Promise<TripFxAlertCandidate[]>;
  findPlan(tripId: string): Promise<null | TripCurrencyPlanEntity>;
  findPlansByTrips(tripIds: string[]): Promise<TripCurrencyPlanEntity[]>;
  findWallets(tripId: string): Promise<TripWalletEntity[]>;
  markAlertSent(tripId: string, day: string): Promise<void>;
  // Idempotent: marking an account that is already a wallet answers the existing mark.
  markWallet(
    tripId: string,
    accountId: string,
    userId: string,
  ): Promise<{ created: boolean; wallet: TripWalletEntity }>;
  savePlan(
    tripId: string,
    input: TripCurrencyPlanInput,
    userId: string,
  ): Promise<{ created: boolean; plan: TripCurrencyPlanEntity }>;
  setOpeningRate(
    tripId: string,
    accountId: string,
    rate: null | string,
  ): Promise<null | TripWalletEntity>;
  // Spec 163 FR 17: `userId` keeps the leftover, `null` brings it back; null when the account is not a wallet.
  setLeftoverKept(
    tripId: string,
    accountId: string,
    userId: null | string,
  ): Promise<null | TripWalletEntity>;
  unmarkWallet(tripId: string, accountId: string): Promise<boolean>;
}
