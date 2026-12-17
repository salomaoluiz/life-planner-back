import { Inject, Injectable } from '@nestjs/common';

import {
  ITripCurrencyDatasource,
  TripAlertRow,
  TripPlanRow,
  TripWalletRow,
} from '@travel/data/repository/datasource/ITripCurrencyDatasource';
import {
  TripCurrencyPlanEntity,
  TripCurrencyPlanInput,
  TripFxAlertCandidate,
  TripWalletEntity,
} from '@travel/domain/entity/TripCurrencyEntity';
import { ITripCurrencyRepository } from '@travel/domain/repository';

function day(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : '';
}
function toAlert(row: TripAlertRow): TripFxAlertCandidate {
  return {
    alertLastSentOn: row.alert_last_sent_on ? day(row.alert_last_sent_on) : null,
    alertRate: (row.alert_rate ?? 0).toString(),
    currency: row.currency,
    endDate: day(row.trip.end_date),
    owner: row.trip.owner,
    ownerId: row.trip.owner_id,
    startDate: day(row.trip.start_date),
    targetAmount: row.target_amount,
    tripId: row.trip_id,
    tripName: row.trip.name,
    userIds: row.trip.travelers.flatMap((traveler) => traveler.user_id ?? []),
  };
}
function toPlan(row: TripPlanRow): TripCurrencyPlanEntity {
  return {
    alertLastSentOn: row.alert_last_sent_on ? day(row.alert_last_sent_on) : null,
    alertRate: row.alert_rate ? row.alert_rate.toFixed(6) : null,
    currency: row.currency,
    targetAmount: row.target_amount,
    tripId: row.trip_id,
    updatedAt: row.updated_at,
  };
}
function toWallet(row: TripWalletRow): TripWalletEntity {
  return {
    accountId: row.account_id,
    createdAt: row.created_at,
    id: row.id,
    leftoverKeptAt: row.leftover_kept_at,
    markedBy: row.marked_by,
    openingRate: row.opening_rate ? row.opening_rate.toFixed(6) : null,
    tripId: row.trip_id,
  };
}

@Injectable()
export class TripCurrencyRepository implements ITripCurrencyRepository {
  constructor(
    @Inject('ITripCurrencyDatasource') private readonly datasource: ITripCurrencyDatasource,
  ) {}

  async countWallets(tripId: string): Promise<number> {
    return this.datasource.countWallets(tripId);
  }

  async deletePlan(tripId: string): Promise<boolean> {
    return this.datasource.deletePlan(tripId);
  }

  async findActiveAlerts(today: string): Promise<TripFxAlertCandidate[]> {
    return (await this.datasource.findActiveAlerts(today)).map(toAlert);
  }

  async findPlan(tripId: string): Promise<null | TripCurrencyPlanEntity> {
    const row = await this.datasource.findPlan(tripId);

    return row ? toPlan(row) : null;
  }

  async findPlansByTrips(tripIds: string[]): Promise<TripCurrencyPlanEntity[]> {
    return (await this.datasource.findPlansByTrips(tripIds)).map(toPlan);
  }

  async findWallets(tripId: string): Promise<TripWalletEntity[]> {
    return (await this.datasource.findWallets(tripId)).map(toWallet);
  }

  async markAlertSent(tripId: string, sentDay: string): Promise<void> {
    await this.datasource.markAlertSent(tripId, sentDay);
  }

  async markWallet(
    tripId: string,
    accountId: string,
    userId: string,
  ): Promise<{ created: boolean; wallet: TripWalletEntity }> {
    const { created, row } = await this.datasource.markWallet(tripId, accountId, userId);

    return { created, wallet: toWallet(row) };
  }

  async savePlan(
    tripId: string,
    input: TripCurrencyPlanInput,
    userId: string,
  ): Promise<{ created: boolean; plan: TripCurrencyPlanEntity }> {
    const { created, row } = await this.datasource.savePlan(tripId, input, userId);

    return { created, plan: toPlan(row) };
  }

  async setLeftoverKept(
    tripId: string,
    accountId: string,
    userId: null | string,
  ): Promise<null | TripWalletEntity> {
    const row = await this.datasource.setLeftoverKept(tripId, accountId, userId);

    return row ? toWallet(row) : null;
  }

  async setOpeningRate(
    tripId: string,
    accountId: string,
    rate: null | string,
  ): Promise<null | TripWalletEntity> {
    const row = await this.datasource.setOpeningRate(tripId, accountId, rate);

    return row ? toWallet(row) : null;
  }

  async unmarkWallet(tripId: string, accountId: string): Promise<boolean> {
    return this.datasource.unmarkWallet(tripId, accountId);
  }
}
