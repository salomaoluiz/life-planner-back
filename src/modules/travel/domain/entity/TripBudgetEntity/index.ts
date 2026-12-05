// Spec 146: the budget of a trip, in BRL cents. `lines` come in the order they were saved.
export interface TripBudgetEntity {
  lines: TripBudgetLineEntity[];
  otherAmount: null | number;
  tripId: string;
  updatedAt: Date;
}
export interface TripBudgetLineEntity {
  amount: number;
  categoryId: string;
  id: string;
  position: number;
}
