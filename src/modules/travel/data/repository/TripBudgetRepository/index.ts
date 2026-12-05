import { Inject, Injectable } from '@nestjs/common';

import {
  ITripBudgetDatasource,
  TripBudgetRow,
} from '@travel/data/repository/datasource/ITripBudgetDatasource';
import { TripBudgetEntity } from '@travel/domain/entity/TripBudgetEntity';
import { ITripBudgetRepository } from '@travel/domain/repository';

function toEntity(row: TripBudgetRow): TripBudgetEntity {
  return {
    lines: row.lines.map((line) => ({
      amount: Number(line.amount),
      categoryId: line.category_id,
      id: line.id,
      position: line.position,
    })),
    otherAmount: row.other_amount === null ? null : Number(row.other_amount),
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

  async save(
    tripId: string,
    budget: { lines: { amount: number; categoryId: string }[]; otherAmount: null | number },
  ): Promise<{ budget: TripBudgetEntity; created: boolean }> {
    const { created, row } = await this.datasource.save(tripId, budget);

    return { budget: toEntity(row), created };
  }
}
