import {
  BudgetNoticeLevel,
  BudgetNoticeState,
  NoticeData,
} from '@travel/domain/entity/TripNoticeEntity';

export interface ITripNoticeRepository {
  // Spec 157 FR 18: the stored state follows the current one (or is created).
  deleteBudgetStatesOfMember(userId: string, familyId: string): Promise<number>;
  // PLANNING and IN_PROGRESS trips where one of the users travels as a MEMBER, with the MEMBER travelers, the bookings and
  // the open checklist items: THREE queries for any number of users and trips. `from`/`to` bound the trip dates.
  findData(userIds: string[], from: string, to: string): Promise<NoticeData>;
  getBudgetStates(tripIds: string[], userIds: string[]): Promise<BudgetNoticeState[]>;
  isMuted(tripId: string, userId: string): Promise<boolean | null>;
  saveBudgetState(tripId: string, userId: string, state: BudgetNoticeLevel): Promise<void>;
  // `false` when the user is not a MEMBER traveler of the trip.
  setMuted(tripId: string, userId: string, muted: boolean): Promise<boolean>;
}
