import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  TripSavingsGoalEntity,
  TripSavingsGoalInput,
  TripSavingsMoveImpact,
} from '@travel/domain/entity/TripSavingsGoalEntity';

export interface ITripSavingsGoalRepository {
  // Clears the link of the monthly transfer; false when the trip has no goal.
  clearTransfer(tripId: string): Promise<boolean>;
  // Removes the goal and its sources only (FR 24); false when there is none.
  delete(tripId: string): Promise<boolean>;
  findByTripId(tripId: string): Promise<null | TripSavingsGoalEntity>;
  // The goals of several trips in ONE read (the Home BEFORE cards).
  findByTripIds(tripIds: string[]): Promise<TripSavingsGoalEntity[]>;
  // Spec 168 FR 22: the goals of the planned trips of the owners that have not started (ONE read, soonest first).
  findByOwners(
    owners: Pick<OwnerAccess, 'owner' | 'ownerId'>[],
    today: string,
  ): Promise<TripSavingsGoalEntity[]>;
  // How many sources and whether the transfer link a move to `familyId` would remove.
  previewMove(tripId: string, familyId: string): Promise<TripSavingsMoveImpact>;
  // ONE transaction: the goal fields and the sources (ids kept for an unchanged account or asset); the link of the
  // monthly transfer is cleared when its destination is no longer an account source (FR 19).
  save(
    tripId: string,
    input: TripSavingsGoalInput,
    createdBy: string,
  ): Promise<{ created: boolean; goal: TripSavingsGoalEntity; transferUnlinked: boolean }>;
  setTransfer(tripId: string, recurrenceId: string): Promise<boolean>;
}
