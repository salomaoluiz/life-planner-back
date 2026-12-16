import { Prisma } from '@db/client';

export interface ITripCurrencyDatasource {
  countWallets(tripId: string): Promise<number>;
  deletePlan(tripId: string): Promise<boolean>;
  findActiveAlerts(today: string): Promise<TripAlertRow[]>;
  findPlan(tripId: string): Promise<null | TripPlanRow>;
  findPlansByTrips(tripIds: string[]): Promise<TripPlanRow[]>;
  findWallets(tripId: string): Promise<TripWalletRow[]>;
  markAlertSent(tripId: string, day: string): Promise<void>;
  markWallet(
    tripId: string,
    accountId: string,
    userId: string,
  ): Promise<{ created: boolean; row: TripWalletRow }>;
  savePlan(
    tripId: string,
    data: { alertRate: null | string; currency: string; target: number },
    userId: string,
  ): Promise<{ created: boolean; row: TripPlanRow }>;
  setLeftoverKept(
    tripId: string,
    accountId: string,
    userId: null | string,
  ): Promise<null | TripWalletRow>;
  setOpeningRate(
    tripId: string,
    accountId: string,
    rate: null | string,
  ): Promise<null | TripWalletRow>;
  unmarkWallet(tripId: string, accountId: string): Promise<boolean>;
}
export const TRIP_ALERT_INCLUDE = {
  trip: {
    select: {
      end_date: true,
      name: true,
      owner: true,
      owner_id: true,
      start_date: true,
      travelers: {
        select: { user_id: true },
        where: { kind: 'MEMBER', notifications_muted: false, user_id: { not: null } },
      },
    },
  },
} satisfies Prisma.TripCurrencyPlanInclude;
export type TripAlertRow = Prisma.TripCurrencyPlanGetPayload<{
  include: typeof TRIP_ALERT_INCLUDE;
}>;
export type TripPlanRow = Prisma.TripCurrencyPlanGetPayload<object>;
export type TripWalletRow = Prisma.TripWalletGetPayload<object>;
