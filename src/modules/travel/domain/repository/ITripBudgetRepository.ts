import { TripBudgetEntity, TripBudgetInput } from '@travel/domain/entity/TripBudgetEntity';

export interface ITripBudgetRepository {
  delete(tripId: string): Promise<boolean>;
  findByTripId(tripId: string): Promise<null | TripBudgetEntity>;
  // Spec 148: the budgets of a comparison in ONE query.
  findByTripIds(tripIds: string[]): Promise<TripBudgetEntity[]>;
  // Replaces the whole budget in ONE transaction; `created` is true on the first save.
  save(
    tripId: string,
    budget: TripBudgetInput,
  ): Promise<{ budget: TripBudgetEntity; created: boolean }>;
}
