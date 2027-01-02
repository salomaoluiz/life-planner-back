import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: IdSchema,
  }),
);
const DaySchema = z.iso.date();
const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
// `now` is only injected by tests; the API leaves it out.
const NowShape = { now: z.date().optional() };
// What every points use case reads: who the caller is and which families they belong to (the API resolves both).
const Caller = { accessibleOwners: AccessibleOwnersSchema, userId: IdSchema };
// A note or a reason is trimmed; its length is the business rule MESSAGE_TOO_LONG (422), not a 400.
const TextSchema = z.string().nullable().optional();

export const GetPointsSchema = z.strictObject({
  ...Caller,
  familyId: IdSchema,
  // The accepted members of the family (resolved by the API): a member with no points shows zeros.
  memberIds: z.array(IdSchema),
  // The viewer's local day: decides the current month.
  today: DaySchema,
});
export type GetPointsInput = z.input<typeof GetPointsSchema>;

export const GetPointsLedgerSchema = z.strictObject({
  ...Caller,
  cursor: z.string().min(1).optional(),
  familyId: IdSchema,
  month: MonthSchema.optional(),
  today: DaySchema,
});
export type GetPointsLedgerInput = z.input<typeof GetPointsLedgerSchema>;

export const SetPointsEnabledSchema = z.strictObject({
  ...Caller,
  enabled: z.boolean(),
  familyId: IdSchema,
  ...NowShape,
});
export type SetPointsEnabledInput = z.input<typeof SetPointsEnabledSchema>;

export const SetPointsGoalSchema = z.strictObject({
  ...Caller,
  familyId: IdSchema,
  points: z.number().int(),
  reward: z.string(),
  today: DaySchema,
  ...NowShape,
});
export type SetPointsGoalInput = z.input<typeof SetPointsGoalSchema>;

export const ClearPointsGoalSchema = z.strictObject({
  ...Caller,
  familyId: IdSchema,
  ...NowShape,
});
export type ClearPointsGoalInput = z.input<typeof ClearPointsGoalSchema>;

export const CreateRewardSchema = z.strictObject({
  ...Caller,
  description: TextSchema,
  familyId: IdSchema,
  name: z.string(),
  points: z.number().int(),
});
export type CreateRewardInput = z.input<typeof CreateRewardSchema>;

export const UpdateRewardSchema = z.strictObject({
  ...Caller,
  description: TextSchema,
  id: IdSchema,
  name: z.string().optional(),
  points: z.number().int().optional(),
});
export type UpdateRewardInput = z.input<typeof UpdateRewardSchema>;

export const ArchiveRewardSchema = z.strictObject({ ...Caller, id: IdSchema });
export type ArchiveRewardInput = z.input<typeof ArchiveRewardSchema>;

export const RequestRedemptionSchema = z.strictObject({
  ...Caller,
  note: TextSchema,
  // The display name of the requester (a snapshot kept on the request).
  requesterName: z.string(),
  rewardId: IdSchema,
});
export type RequestRedemptionInput = z.input<typeof RequestRedemptionSchema>;

// Confirm, refuse and cancel act on one request.
export const ResolveRedemptionSchema = z.strictObject({
  ...Caller,
  id: IdSchema,
  // Refuse only.
  reason: TextSchema,
  // The display name of who answers (a snapshot kept on the request).
  resolverName: z.string().optional(),
  ...NowShape,
});
export type ResolveRedemptionInput = z.input<typeof ResolveRedemptionSchema>;

export const PointsContextSchema = z.strictObject({ ...Caller, today: DaySchema });
export type PointsContextInput = z.input<typeof PointsContextSchema>;

export const MemberRedemptionsSchema = z.strictObject({
  familyId: IdSchema,
  userId: IdSchema,
  ...NowShape,
});
export type MemberRedemptionsInput = z.input<typeof MemberRedemptionsSchema>;

export const FamilyPointsSchema = z.strictObject({ familyId: IdSchema });
export type FamilyPointsInput = z.input<typeof FamilyPointsSchema>;

export const UserPointsSchema = z.strictObject({ userId: IdSchema });
export type UserPointsInput = z.input<typeof UserPointsSchema>;
