import {
  GuestExpenseEntity,
  GuestExpenseInput,
  ShareTargetRef,
  StoredSplitGroup,
  TravelerSplitUsage,
  TripShareEntity,
  TripShareInput,
  TripSplitSettingsEntity,
} from '@travel/domain/entity/TripSplitEntity';

export interface ITripSplitRepository {
  countGuestExpenses(tripId: string): Promise<number>;
  // Writes the guest expense and its share in ONE transaction.
  createGuestExpense(
    tripId: string,
    expense: GuestExpenseInput,
    share: Pick<TripShareInput, 'mode' | 'people'>,
    userId: string,
  ): Promise<GuestExpenseEntity>;
  deleteGuestExpense(id: string): Promise<boolean>;
  findGroups(tripId: string): Promise<StoredSplitGroup[]>;
  findGuestExpense(id: string): Promise<GuestExpenseEntity | null>;
  findSettings(tripId: string): Promise<null | TripSplitSettingsEntity>;
  findShares(tripId: string): Promise<TripShareEntity[]>;
  findUsage(tripId: string, travelerIds: string[]): Promise<TravelerSplitUsage[]>;
  listGuestExpenses(tripId: string): Promise<GuestExpenseEntity[]>;
  // Deletes the shares of finance targets that are no longer linked to the trip (FR 29).
  pruneShares(tripId: string, validTargets: ShareTargetRef[]): Promise<number>;
  // Removes the travelers from every share and deletes the guest expenses they paid (FR 27); returns the deleted ones.
  redistribute(
    tripId: string,
    travelerIds: string[],
  ): Promise<{ deletedGuestExpenses: number; unsharedTargets: number }>;
  replaceGroups(
    tripId: string,
    groups: { id?: string; name: string; travelerIds: string[] }[],
  ): Promise<void>;
  saveSettings(tripId: string, settings: TripSplitSettingsEntity, userId: string): Promise<void>;
  updateGuestExpense(
    id: string,
    expense: GuestExpenseInput,
    share: null | Pick<TripShareInput, 'mode' | 'people'>,
    userId: string,
  ): Promise<GuestExpenseEntity>;
  // Upserts and removes shares in ONE transaction (replacing the people of an existing share).
  writeShares(
    tripId: string,
    changes: { deletes: ShareTargetRef[]; upserts: TripShareInput[] },
    userId: null | string,
  ): Promise<TripShareEntity[]>;
}
