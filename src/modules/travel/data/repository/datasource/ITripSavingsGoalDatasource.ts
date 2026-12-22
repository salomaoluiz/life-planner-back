import { OwnerType, Prisma } from '@db/client';
import { TripSavingsGoalInput } from '@travel/domain/entity/TripSavingsGoalEntity';

export const TRIP_SAVINGS_GOAL_INCLUDE = {
  sources: { orderBy: { position: 'asc' } },
} satisfies Prisma.TripSavingsGoalInclude;

export interface ITripSavingsGoalDatasource {
  clearTransfer(tripId: string): Promise<boolean>;
  delete(tripId: string): Promise<boolean>;
  findByTripId(tripId: string): Promise<null | TripSavingsGoalRow>;
  findByTripIds(tripIds: string[]): Promise<TripSavingsGoalRow[]>;
  // Spec 168 FR 22: the goals of the planned trips of the owners that start after `today` (cancelled trips left out).
  findByOwners(
    owners: { owner: OwnerType; owner_id: string }[],
    today: Date,
  ): Promise<TripSavingsGoalRow[]>;
  previewMove(
    tripId: string,
    familyId: string,
  ): Promise<{ sourcesRemoved: number; transferUnlinked: boolean }>;
  save(
    tripId: string,
    input: TripSavingsGoalInput,
    createdBy: string,
  ): Promise<{ created: boolean; row: TripSavingsGoalRow; transferUnlinked: boolean }>;
  setTransfer(tripId: string, recurrenceId: string): Promise<boolean>;
}
export type TripSavingsGoalRow = Prisma.TripSavingsGoalGetPayload<{
  include: typeof TRIP_SAVINGS_GOAL_INCLUDE;
}>;
