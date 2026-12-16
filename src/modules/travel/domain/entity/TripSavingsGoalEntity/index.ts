import { TripSavingsSourceKind } from '@travel/domain/enum';

// Spec 161: the savings goal of a trip, in BRL cents. `targetAmount` is null while the goal follows the budget.
export interface TripSavingsGoalEntity {
  createdAt: Date;
  deadline: string;
  followBudget: boolean;
  id: string;
  sources: TripSavingsSourceEntity[];
  targetAmount: null | number;
  transferRecurrenceId: null | string;
  tripId: string;
  updatedAt: Date;
}
export interface TripSavingsSourceEntity {
  accountId: null | string;
  assetId: null | string;
  capAmount: null | number;
  id: string;
  kind: TripSavingsSourceKind;
  position: number;
}
// What a save carries (FR 1-6): the sources replace the stored list in the order sent.
export interface TripSavingsGoalInput {
  deadline: string;
  followBudget: boolean;
  sources: TripSavingsSourceInput[];
  targetAmount: null | number;
}
export interface TripSavingsSourceInput {
  accountId?: string;
  assetId?: string;
  capAmount: null | number;
  kind: TripSavingsSourceKind;
}
// FR 42 move preview.
export interface TripSavingsMoveImpact {
  sourcesRemoved: number;
  transferUnlinked: boolean;
}
