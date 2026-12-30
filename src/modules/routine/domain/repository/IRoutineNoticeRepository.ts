// Spec 180: the per-user per-routine mute of the routine notices.
export interface IRoutineNoticeRepository {
  // The ids of the routines the user muted, ONE read.
  findMutesOfUser(userId: string): Promise<Set<string>>;
  // ONE read: `muteKey(routineId, userId)` of every mute on those routines.
  findMutes(routineIds: string[]): Promise<Set<string>>;
  isMuted(routineId: string, userId: string): Promise<boolean>;
  // Idempotent (ON CONFLICT DO NOTHING / deleteMany), never a nested create + deleteMany.
  setMuted(routineId: string, userId: string, muted: boolean): Promise<void>;
}

export function muteKey(routineId: string, userId: string): string {
  return `${routineId}|${userId}`;
}
