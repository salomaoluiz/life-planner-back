import { Inject, Injectable } from '@nestjs/common';

import {
  ITripBudgetDatasource,
  TripBudgetRow,
} from '@travel/data/repository/datasource/ITripBudgetDatasource';
import { TripBudgetEntity, TripBudgetInput } from '@travel/domain/entity/TripBudgetEntity';
import { ITripBudgetRepository } from '@travel/domain/repository';

function toEntity(row: TripBudgetRow): TripBudgetEntity {
  return {
    lines: row.lines.map((line) => ({
      amount: Number(line.amount),
      categoryId: line.category_id,
      id: line.id,
      inDaily: line.in_daily,
      position: line.position,
    })),
    otherAmount: row.other_amount === null ? null : Number(row.other_amount),
    otherInDaily: row.other_in_daily,
    tripId: row.trip_id,
    updatedAt: row.updated_at,
  };
}

@Injectable()
export class TripBudgetRepository implements ITripBudgetRepository {
  constructor(
    @Inject('ITripBudgetDatasource') private readonly datasource: ITripBudgetDatasource,
  ) {}

  async delete(tripId: string): Promise<boolean> {
    return this.datasource.delete(tripId);
  }

  async findByTripId(tripId: string): Promise<null | TripBudgetEntity> {
    const row = await this.datasource.findByTripId(tripId);

    return row ? toEntity(row) : null;
  }

  async findByTripIds(tripIds: string[]): Promise<TripBudgetEntity[]> {
    return (await this.datasource.findByTripIds(tripIds)).map(toEntity);
  }

  async save(
    tripId: string,
    budget: TripBudgetInput,
  ): Promise<{ budget: TripBudgetEntity; created: boolean }> {
    const { created, row } = await this.datasource.save(tripId, budget);

    return { budget: toEntity(row), created };
  }
}
