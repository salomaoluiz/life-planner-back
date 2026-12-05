import { TripBudgetEntity } from '@travel/domain/entity/TripBudgetEntity';

export interface ITripBudgetRepository {
  delete(tripId: string): Promise<boolean>;
  findByTripId(tripId: string): Promise<null | TripBudgetEntity>;
  // Replaces the whole budget in ONE transaction; `created` is true on the first save.
  save(
    tripId: string,
    budget: { lines: { amount: number; categoryId: string }[]; otherAmount: null | number },
  ): Promise<{ budget: TripBudgetEntity; created: boolean }>;
}
