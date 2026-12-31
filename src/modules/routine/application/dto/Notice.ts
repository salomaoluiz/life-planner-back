import { z } from 'zod';

import { ToInstant } from '@routine/domain/service/RoutineReminderPlan';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const OwnerAccessSchema = z.object({
  archived: z.boolean().optional(),
  owner: z.enum(OwnerType),
  ownerId: IdSchema,
});
const ClockSchema = z.object({
  minutes: z.number().int().min(0).max(1439),
  today: z.iso.date(),
});
const MemberIdsSchema = z.custom<Map<string, string[]>>((value) => value instanceof Map);
// The tick does not know the families before it reads the tasks: it may pass a loader of the member ids of those families.
export type MemberIdsLoader = (familyIds: string[]) => Promise<Map<string, string[]>>;
const MemberIdsOrLoaderSchema = z.union([
  MemberIdsSchema,
  z.custom<MemberIdsLoader>((value) => typeof value === 'function'),
]);
const ToInstantSchema = z.custom<ToInstant>((value) => typeof value === 'function');
const QuietSchema = z.object({
  endMinute: z.number().int().min(0).max(1439),
  startMinute: z.number().int().min(0).max(1439),
});

// Spec 180 B4: the timed occurrences of a date range. `owners` undefined = every owner (the candidate step of the tick).
export const DueTimedOccurrencesSchema = z.strictObject({
  from: z.iso.date(),
  memberIdsByFamily: MemberIdsOrLoaderSchema,
  owners: z.array(OwnerAccessSchema).optional(),
  routineId: IdSchema.optional(),
  to: z.iso.date(),
});
export type DueTimedOccurrencesInput = z.input<typeof DueTimedOccurrencesSchema>;

// Spec 180 B4: the missed streaks of the family tasks the owners hold.
export const MissedStreaksSchema = z.strictObject({
  accessibleOwners: z.array(OwnerAccessSchema),
  clock: ClockSchema,
  memberIdsByFamily: MemberIdsSchema,
  now: z.date().optional(),
});
export type MissedStreaksInput = z.input<typeof MissedStreaksSchema>;

// Spec 180 B5: the daily summary lines of a page of users (each in their own time zone).
export const DaySummaryForUsersSchema = z.strictObject({
  now: z.date(),
  users: z.array(
    z.object({
      accessibleOwners: z.array(OwnerAccessSchema),
      memberIdsByFamily: MemberIdsSchema,
      timeZone: z.string().min(1),
      userId: IdSchema,
    }),
  ),
});
export type DaySummaryForUsersInput = z.input<typeof DaySummaryForUsersSchema>;

// Spec 180 B6: the mute and the modal reads.
export const SetMuteSchema = z.strictObject({
  accessibleOwners: z.array(OwnerAccessSchema),
  muted: z.boolean(),
  routineId: IdSchema,
  userId: IdSchema,
});
export type SetMuteInput = z.input<typeof SetMuteSchema>;
export const GetMutesSchema = z.strictObject({ routineIds: z.array(IdSchema) });
export type GetMutesInput = z.input<typeof GetMutesSchema>;
// The viewer is the only recipient that matters, and they are a member of every family they read: no member list is needed.
export const UpcomingRemindersSchema = z.strictObject({
  accessibleOwners: z.array(OwnerAccessSchema),
  // The 124 family switches the user turned off (a routine of such a family gets no reminders).
  disabledFamilyIds: z.array(IdSchema),
  now: z.date(),
  quiet: QuietSchema,
  reminderEnabled: z.boolean(),
  routineId: IdSchema,
  timeZone: z.string().min(1),
  toInstant: ToInstantSchema,
  userId: IdSchema,
});
export type UpcomingRemindersInput = z.input<typeof UpcomingRemindersSchema>;
export const NoticesTodaySchema = z.strictObject({
  accessibleOwners: z.array(OwnerAccessSchema),
  now: z.date(),
  quiet: QuietSchema,
  summaryMinute: z.number().int().min(0).max(1439),
  timeZone: z.string().min(1),
  toInstant: ToInstantSchema,
  userId: IdSchema,
});
export type NoticesTodayInput = z.input<typeof NoticesTodaySchema>;

// Spec 183 B6: the report numbers of a PAGE of users (each in their own time zone), for the Monday and day 1 notices.
export const ReportForUsersSchema = z.strictObject({
  now: z.date(),
  users: z.array(
    z.object({
      accessibleOwners: z.array(OwnerAccessSchema),
      memberIdsByFamily: MemberIdsSchema,
      timeZone: z.string().min(1),
      userId: IdSchema,
    }),
  ),
});
export type ReportForUsersInput = z.input<typeof ReportForUsersSchema>;
