import { Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import {
  ITripCurrencyDatasource,
  TRIP_ALERT_INCLUDE,
  TripAlertRow,
  TripPlanRow,
  TripWalletRow,
} from '@travel/data/repository/datasource/ITripCurrencyDatasource';

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

@Injectable()
export class TripCurrencyDatasource implements ITripCurrencyDatasource {
  constructor(private readonly db: Database) {}

  async countWallets(tripId: string): Promise<number> {
    return this.db.client.tripWallet.count({ where: { trip_id: tripId } });
  }

  async deletePlan(tripId: string): Promise<boolean> {
    const { count } = await this.db.client.tripCurrencyPlan.deleteMany({
      where: { trip_id: tripId },
    });

    return count > 0;
  }

  // Spec 162 FR 17: plans with an alert whose trip is neither CANCELLED nor DONE and has not started, ONE query.
  async findActiveAlerts(today: string): Promise<TripAlertRow[]> {
    return this.db.client.tripCurrencyPlan.findMany({
      include: TRIP_ALERT_INCLUDE,
      relationLoadStrategy: 'join',
      where: {
        alert_rate: { not: null },
        trip: {
          start_date: { gt: toDate(today) },
          status: { notIn: ['CANCELLED', 'DONE', 'IDEA'] },
        },
      },
    });
  }

  async findPlan(tripId: string): Promise<null | TripPlanRow> {
    return this.db.client.tripCurrencyPlan.findUnique({ where: { trip_id: tripId } });
  }

  async findPlansByTrips(tripIds: string[]): Promise<TripPlanRow[]> {
    return this.db.client.tripCurrencyPlan.findMany({ where: { trip_id: { in: tripIds } } });
  }

  async findWallets(tripId: string): Promise<TripWalletRow[]> {
    return this.db.client.tripWallet.findMany({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { trip_id: tripId },
    });
  }

  async markAlertSent(tripId: string, day: string): Promise<void> {
    await this.db.client.tripCurrencyPlan.updateMany({
      data: { alert_last_sent_on: toDate(day) },
      where: { trip_id: tripId },
    });
  }

  async markWallet(
    tripId: string,
    accountId: string,
    userId: string,
  ): Promise<{ created: boolean; row: TripWalletRow }> {
    const existing = await this.db.client.tripWallet.findUnique({
      where: { trip_id_account_id: { account_id: accountId, trip_id: tripId } },
    });

    if (existing) {
      return { created: false, row: existing };
    }

    const row = await this.db.client.tripWallet.create({
      data: { account_id: accountId, marked_by: userId, trip_id: tripId },
    });

    return { created: true, row };
  }

  async savePlan(
    tripId: string,
    data: { alertRate: null | string; currency: string; target: number },
    userId: string,
  ): Promise<{ created: boolean; row: TripPlanRow }> {
    const existing = await this.db.client.tripCurrencyPlan.findUnique({
      select: { trip_id: true },
      where: { trip_id: tripId },
    });
    const row = await this.db.client.tripCurrencyPlan.upsert({
      create: {
        alert_rate: data.alertRate,
        created_by: userId,
        currency: data.currency,
        target_amount: data.target,
        trip_id: tripId,
      },
      // A new alert rate or currency starts a fresh day: the alert may fire again today.
      update: {
        alert_last_sent_on: null,
        alert_rate: data.alertRate,
        currency: data.currency,
        target_amount: data.target,
      },
      where: { trip_id: tripId },
    });

    return { created: !existing, row };
  }

  async setLeftoverKept(
    tripId: string,
    accountId: string,
    userId: null | string,
  ): Promise<null | TripWalletRow> {
    const { count } = await this.db.client.tripWallet.updateMany({
      data: { leftover_kept_at: userId ? new Date() : null, leftover_kept_by: userId },
      where: { account_id: accountId, trip_id: tripId },
    });

    if (count === 0) {
      return null;
    }

    return this.db.client.tripWallet.findUnique({
      where: { trip_id_account_id: { account_id: accountId, trip_id: tripId } },
    });
  }

  async setOpeningRate(
    tripId: string,
    accountId: string,
    rate: null | string,
  ): Promise<null | TripWalletRow> {
    const { count } = await this.db.client.tripWallet.updateMany({
      data: { opening_rate: rate },
      where: { account_id: accountId, trip_id: tripId },
    });

    if (count === 0) {
      return null;
    }

    return this.db.client.tripWallet.findUnique({
      where: { trip_id_account_id: { account_id: accountId, trip_id: tripId } },
    });
  }

  async unmarkWallet(tripId: string, accountId: string): Promise<boolean> {
    const { count } = await this.db.client.tripWallet.deleteMany({
      where: { account_id: accountId, trip_id: tripId },
    });

    return count > 0;
  }
}
