import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CompareTripsInput, CompareTripsSchema } from '@travel/application/dto/Trip';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripBudgetEntity } from '@travel/domain/entity/TripBudgetEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripBudgetRepository, ITripRepository } from '@travel/domain/repository';

export interface CompareTripsOutput {
  budgets: Record<string, TripBudgetEntity>;
  // In the order of the ids asked for.
  trips: TripEntity[];
}

// Spec 148 FR 16 and section 7: the 2 to 4 trips of a comparison with their budgets, ONE read of each. Any id the
// caller cannot read is a plain 404.
export class CompareTripsUseCase implements UseCaseWithParams<
  CompareTripsInput,
  CompareTripsOutput
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBudgetRepository') private readonly budgets: ITripBudgetRepository,
  ) {}

  async execute(params: CompareTripsInput): Promise<CompareTripsOutput> {
    const input = validate(CompareTripsSchema, params);
    const [found, budgets] = await Promise.all([
      this.trips.findByIds(input.ids),
      this.budgets.findByTripIds(input.ids),
    ]);
    const byId = new Map(found.map((trip) => [trip.id, trip]));
    const trips = input.ids.map((id) => {
      const trip = byId.get(id);

      if (!trip || !hasOwnerAccess(input.accessibleOwners, trip)) {
        throw new NotFoundException();
      }

      return trip;
    });

    return {
      budgets: Object.fromEntries(budgets.map((budget) => [budget.tripId, budget])),
      trips,
    };
  }
}
