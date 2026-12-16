import { Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import {
  ITripBudgetDatasource,
  TRIP_BUDGET_INCLUDE,
  TripBudgetRow,
} from '@travel/data/repository/datasource/ITripBudgetDatasource';
import { TripBudgetInput } from '@travel/domain/entity/TripBudgetEntity';

@Injectable()
export class TripBudgetDatasource implements ITripBudgetDatasource {
  constructor(private readonly db: Database) {}

  // Spec 161 FR 3: a goal that follows the budget keeps the total just before the delete as a fixed target, in the
  // same transaction, so it never ends up without a target.
  async delete(tripId: string): Promise<boolean> {
    return this.db.client.$transaction(async (tx) => {
      const budget = await tx.tripBudget.findUnique({
        include: { lines: { select: { amount: true } } },
        where: { trip_id: tripId },
      });

      if (!budget) {
        return false;
      }

      const total =
        budget.lines.reduce((sum, line) => sum + line.amount, 0n) + (budget.other_amount ?? 0n);

      if (total > 0n) {
        await tx.tripSavingsGoal.updateMany({
          data: { follow_budget: false, target_amount: total },
          where: { follow_budget: true, trip_id: tripId },
        });
      }

      const { count } = await tx.tripBudget.deleteMany({ where: { trip_id: tripId } });

      return count > 0;
    });
  }

  async findByTripId(tripId: string): Promise<null | TripBudgetRow> {
    return this.db.client.tripBudget.findUnique({
      include: TRIP_BUDGET_INCLUDE,
      where: { trip_id: tripId },
    });
  }

  // Spec 148: the budgets of a comparison in ONE query.
  async findByTripIds(tripIds: string[]): Promise<TripBudgetRow[]> {
    return this.db.client.tripBudget.findMany({
      include: TRIP_BUDGET_INCLUDE,
      where: { trip_id: { in: tripIds } },
    });
  }

  // Spec 146 FR 14: saving replaces the whole budget (the lines in the order sent) in one transaction.
  async save(
    tripId: string,
    budget: TripBudgetInput,
  ): Promise<{ created: boolean; row: TripBudgetRow }> {
    return this.db.client.$transaction(async (tx) => {
      const existing = await tx.tripBudget.findUnique({
        select: { trip_id: true },
        where: { trip_id: tripId },
      });

      await tx.tripBudget.upsert({
        create: {
          other_amount: budget.otherAmount,
          other_in_daily: budget.otherInDaily,
          trip_id: tripId,
        },
        update: { other_amount: budget.otherAmount, other_in_daily: budget.otherInDaily },
        where: { trip_id: tripId },
      });
      await tx.tripBudgetLine.deleteMany({ where: { trip_id: tripId } });
      await tx.tripBudgetLine.createMany({
        data: budget.lines.map((line, position) => ({
          amount: line.amount,
          category_id: line.categoryId,
          in_daily: line.inDaily,
          position,
          trip_id: tripId,
        })),
      });

      return {
        created: existing === null,
        row: await tx.tripBudget.findUniqueOrThrow({
          include: TRIP_BUDGET_INCLUDE,
          where: { trip_id: tripId },
        }),
      };
    });
  }
}
