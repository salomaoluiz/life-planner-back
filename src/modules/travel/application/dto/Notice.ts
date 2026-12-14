import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const DaySchema = z.iso.date();
const IdSchema = z.string().min(1);

// Spec 157 section 7: `GET|PUT /travel/trips/:id/notices`.
export const GetTripNoticeSettingsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  userId: IdSchema,
});
export type GetTripNoticeSettingsInput = z.input<typeof GetTripNoticeSettingsSchema>;
export const SetTripNoticesMutedSchema = GetTripNoticeSettingsSchema.extend({ muted: z.boolean() });
export type SetTripNoticesMutedInput = z.input<typeof SetTripNoticesMutedSchema>;

// FR 19: what the tick reads for a page of users on their local dates.
export const FindTripNoticeDataSchema = z.object({
  from: DaySchema,
  to: DaySchema,
  userIds: z.array(IdSchema).min(1).max(1000),
});
export type FindTripNoticeDataInput = z.input<typeof FindTripNoticeDataSchema>;

// FR 9: the users a reminder step may have to notify.
export const FindTripReminderUsersSchema = z.object({ from: DaySchema, to: DaySchema });
export type FindTripReminderUsersInput = z.input<typeof FindTripReminderUsersSchema>;

// FR 18: the observed total state per trip, and the users that travel on it.
export const CheckTripBudgetNoticesSchema = z.object({
  observed: z.array(
    z.object({
      state: z.enum(['NONE', 'OK', 'OVER', 'WARNING']),
      tripId: IdSchema,
      userIds: z.array(IdSchema).min(1),
    }),
  ),
});
export type CheckTripBudgetNoticesInput = z.input<typeof CheckTripBudgetNoticesSchema>;

export const DeleteBudgetStatesSchema = z.object({ familyId: IdSchema, userId: IdSchema });
export type DeleteBudgetStatesInput = z.input<typeof DeleteBudgetStatesSchema>;
