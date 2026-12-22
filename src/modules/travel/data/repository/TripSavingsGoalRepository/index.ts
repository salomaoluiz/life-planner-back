import { Inject, Injectable } from '@nestjs/common';

import {
  ITripSavingsGoalDatasource,
  TripSavingsGoalRow,
} from '@travel/data/repository/datasource/ITripSavingsGoalDatasource';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  TripSavingsGoalEntity,
  TripSavingsGoalInput,
  TripSavingsMoveImpact,
} from '@travel/domain/entity/TripSavingsGoalEntity';
import { TripSavingsSourceKind } from '@travel/domain/enum';
import { ITripSavingsGoalRepository } from '@travel/domain/repository';

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function toEntity(row: TripSavingsGoalRow): TripSavingsGoalEntity {
  return {
    createdAt: row.created_at,
    deadline: day(row.deadline),
    followBudget: row.follow_budget,
    id: row.id,
    sources: row.sources.map((source) => ({
      accountId: source.account_id,
      assetId: source.asset_id,
      capAmount: source.cap_amount === null ? null : Number(source.cap_amount),
      id: source.id,
      kind: TripSavingsSourceKind[source.kind],
      position: source.position,
    })),
    targetAmount: row.target_amount === null ? null : Number(row.target_amount),
    transferRecurrenceId: row.transfer_recurrence_id,
    tripId: row.trip_id,
    updatedAt: row.updated_at,
  };
}

@Injectable()
export class TripSavingsGoalRepository implements ITripSavingsGoalRepository {
  constructor(
    @Inject('ITripSavingsGoalDatasource') private readonly datasource: ITripSavingsGoalDatasource,
  ) {}

  async clearTransfer(tripId: string): Promise<boolean> {
    return this.datasource.clearTransfer(tripId);
  }

  async delete(tripId: string): Promise<boolean> {
    return this.datasource.delete(tripId);
  }

  async findByOwners(
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
    today: string,
  ): Promise<TripSavingsGoalEntity[]> {
    const rows = await this.datasource.findByOwners(
      owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
      new Date(`${today}T00:00:00.000Z`),
    );

    return rows.map(toEntity);
  }

  async findByTripId(tripId: string): Promise<null | TripSavingsGoalEntity> {
    const row = await this.datasource.findByTripId(tripId);

    return row ? toEntity(row) : null;
  }

  async findByTripIds(tripIds: string[]): Promise<TripSavingsGoalEntity[]> {
    return (await this.datasource.findByTripIds(tripIds)).map(toEntity);
  }

  async previewMove(tripId: string, familyId: string): Promise<TripSavingsMoveImpact> {
    return this.datasource.previewMove(tripId, familyId);
  }

  async save(
    tripId: string,
    input: TripSavingsGoalInput,
    createdBy: string,
  ): Promise<{ created: boolean; goal: TripSavingsGoalEntity; transferUnlinked: boolean }> {
    const { created, row, transferUnlinked } = await this.datasource.save(tripId, input, createdBy);

    return { created, goal: toEntity(row), transferUnlinked };
  }

  async setTransfer(tripId: string, recurrenceId: string): Promise<boolean> {
    return this.datasource.setTransfer(tripId, recurrenceId);
  }
}
