import { Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { SetTripBudgetInput, SetTripBudgetSchema } from '@travel/application/dto/Trip';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripBudgetEntity } from '@travel/domain/entity/TripBudgetEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { BudgetCategoryRefusal } from '@travel/domain/enum';
import { ITripBudgetRepository, ITripRepository } from '@travel/domain/repository';
import { checkBudget } from '@travel/domain/service/TripBudgetRules';

export interface SetTripBudgetResult {
  budget: TripBudgetEntity;
  created: boolean;
  trip: TripEntity;
}

const MESSAGES = {
  BUDGET_EMPTY: 'Add a category or an amount for Others',
  DUPLICATE_CATEGORY: 'A category can have one line only',
} as const;

// Spec 146 FR 1 to 3, 14: replaces the whole budget. An archived category is accepted only when it already has a line.
export class SetTripBudgetUseCase implements UseCaseWithParams<
  SetTripBudgetInput,
  SetTripBudgetResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBudgetRepository') private readonly budgets: ITripBudgetRepository,
  ) {}

  async execute(params: SetTripBudgetInput): Promise<SetTripBudgetResult> {
    const input = validate(SetTripBudgetSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);

    const refusal = checkBudget(input);

    if (refusal) {
      throw tripRefusal(refusal, MESSAGES[refusal]);
    }

    const existing = await this.budgets.findByTripId(trip.id);
    const kept = new Set(existing?.lines.map((line) => line.categoryId));
    const refused = new Map(input.allowed.refused.map((item) => [item.categoryId, item.reason]));

    for (const line of input.lines) {
      const reason = refused.get(line.categoryId);

      if (reason && !(reason === BudgetCategoryRefusal.ARCHIVED && kept.has(line.categoryId))) {
        throw new UnprocessableEntityException({
          categoryId: line.categoryId,
          code: 'CATEGORY_NOT_ALLOWED',
          message: 'This category cannot be used in this trip',
          reason,
          statusCode: 422,
        });
      }
      if (!reason && !input.allowed.allowed.includes(line.categoryId)) {
        throw new UnprocessableEntityException({
          categoryId: line.categoryId,
          code: 'CATEGORY_NOT_ALLOWED',
          message: 'This category cannot be used in this trip',
          reason: BudgetCategoryRefusal.NOT_READABLE,
          statusCode: 422,
        });
      }
    }

    const saved = await this.budgets.save(trip.id, {
      lines: input.lines,
      otherAmount: input.otherAmount,
      otherInDaily: input.otherInDaily,
    });

    return { ...saved, trip };
  }
}
