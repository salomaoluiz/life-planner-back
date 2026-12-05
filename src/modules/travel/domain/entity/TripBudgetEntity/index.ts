// Spec 146: the budget of a trip, in BRL cents. `lines` come in the order they were saved.
export interface TripBudgetEntity {
  lines: TripBudgetLineEntity[];
  otherAmount: null | number;
  // Spec 147: Others counts in the daily allowance.
  otherInDaily: boolean;
  tripId: string;
  updatedAt: Date;
}
export interface TripBudgetLineEntity {
  amount: number;
  categoryId: string;
  id: string;
  // Spec 147: the line counts in the daily allowance.
  inDaily: boolean;
  position: number;
}
// What a save carries (spec 146 FR 14, spec 147 FR 4).
export interface TripBudgetInput {
  lines: { amount: number; categoryId: string; inDaily: boolean }[];
  otherAmount: null | number;
  otherInDaily: boolean;
}
