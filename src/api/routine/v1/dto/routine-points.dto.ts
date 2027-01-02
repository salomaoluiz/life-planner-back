import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  ROUTINE_POINTS_GOAL_LIMITS,
  ROUTINE_REWARD_LIMITS,
  RoutineRedemptionStatus,
} from '@routine/domain/enum';

const DaySchema = z.iso.date();
const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
// A note or a reason: its length is the business rule 422 MESSAGE_TOO_LONG (as the swap note), so it is not capped here.
const TextSchema = z.string().nullable().optional();

// Spec 189 section 7: every route takes the family through `familyId`.
export const PointsQueryApiSchema = z.strictObject({ familyId: z.uuid() });
export const PointsLedgerQueryApiSchema = z.strictObject({
  cursor: z.string().min(1).max(300).optional(),
  familyId: z.uuid(),
  month: MonthSchema.optional(),
});
export const PointsSettingsBodyApiSchema = z.strictObject({
  enabled: z.boolean(),
  familyId: z.uuid(),
});
export const PointsGoalBodyApiSchema = z.strictObject({
  familyId: z.uuid(),
  points: z
    .number()
    .int()
    .min(ROUTINE_POINTS_GOAL_LIMITS.pointsMin)
    .max(ROUTINE_POINTS_GOAL_LIMITS.pointsMax),
  reward: z.string().trim().min(1).max(ROUTINE_POINTS_GOAL_LIMITS.rewardLength),
});
export const RewardBodyApiSchema = z.strictObject({
  description: z.string().trim().max(ROUTINE_REWARD_LIMITS.descriptionLength).optional(),
  familyId: z.uuid(),
  name: z.string().trim().min(1).max(ROUTINE_REWARD_LIMITS.nameLength),
  points: z
    .number()
    .int()
    .min(ROUTINE_REWARD_LIMITS.pointsMin)
    .max(ROUTINE_REWARD_LIMITS.pointsMax),
});
// PATCH: every field optional; `description: null` clears it.
export const RewardPatchBodyApiSchema = z.strictObject({
  description: z.string().trim().max(ROUTINE_REWARD_LIMITS.descriptionLength).nullable().optional(),
  name: z.string().trim().min(1).max(ROUTINE_REWARD_LIMITS.nameLength).optional(),
  points: z
    .number()
    .int()
    .min(ROUTINE_REWARD_LIMITS.pointsMin)
    .max(ROUTINE_REWARD_LIMITS.pointsMax)
    .optional(),
});
export const RedeemBodyApiSchema = z.strictObject({ note: TextSchema });
export const RefuseBodyApiSchema = z.strictObject({ reason: TextSchema });

const PointsPersonApiSchema = z.strictObject({ id: z.string(), name: z.string() });
const RewardApiSchema = z.strictObject({
  description: z.string().optional(),
  id: z.uuid(),
  name: z.string(),
  points: z.number().int(),
});
const RedemptionApiSchema = z.strictObject({
  createdAt: z.string(),
  id: z.uuid(),
  note: z.string().optional(),
  points: z.number().int(),
  refuseReason: z.string().optional(),
  requestedBy: PointsPersonApiSchema,
  resolution: z.literal('MEMBER_LEFT').optional(),
  resolvedAt: z.string().optional(),
  resolvedBy: PointsPersonApiSchema.optional(),
  rewardId: z.uuid().optional(),
  rewardName: z.string(),
  status: z.enum(RoutineRedemptionStatus),
});
const GoalApiSchema = z.strictObject({
  earned: z.number().int(),
  months: z.array(z.strictObject({ earned: z.number().int(), month: MonthSchema })),
  points: z.number().int(),
  reached: z.boolean(),
  reward: z.string(),
  updatedByName: z.string().optional(),
});
const PointsOverviewApiSchema = z.strictObject({
  enabled: z.boolean(),
  enabledAt: z.string().optional(),
  familyId: z.uuid(),
  goal: GoalApiSchema.optional(),
  members: z
    .array(
      z.strictObject({
        available: z.number().int(),
        balance: z.number().int(),
        earnedThisMonth: z.number().int(),
        isMe: z.boolean(),
        name: z.string(),
        reserved: z.number().int(),
        userId: z.string(),
      }),
    )
    .optional(),
  pointsByWeight: z.record(z.string(), z.number().int()),
  readOnly: z.boolean(),
  requests: z
    .array(
      z.strictObject({
        canCancel: z.boolean(),
        canConfirm: z.boolean(),
        createdAt: z.string(),
        id: z.uuid(),
        note: z.string().optional(),
        points: z.number().int(),
        requestedBy: PointsPersonApiSchema,
        rewardId: z.uuid().optional(),
        rewardName: z.string(),
      }),
    )
    .optional(),
  rewards: z.array(RewardApiSchema).optional(),
  today: DaySchema.optional(),
});
const LedgerItemApiSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    coveredUserName: z.string().optional(),
    date: DaySchema,
    kind: z.literal('EARNED'),
    points: z.number().int(),
    routineName: z.string(),
    taskId: z.uuid(),
    taskName: z.string(),
    weight: z.number().int().optional(),
  }),
  z.strictObject({
    date: DaySchema,
    kind: z.literal('REDEMPTION'),
    points: z.number().int(),
    resolvedByName: z.string().optional(),
    rewardName: z.string(),
    status: z.enum(RoutineRedemptionStatus),
  }),
]);
const PointsLedgerApiSchema = z.strictObject({
  items: z.array(LedgerItemApiSchema),
  nextCursor: z.string().optional(),
  summary: z
    .strictObject({
      earned: z.number().int(),
      reserved: z.number().int(),
      spent: z.number().int(),
    })
    .optional(),
});
const PointsGoalResultApiSchema = z.strictObject({ goal: GoalApiSchema.optional() });
const RewardItemApiSchema = z.strictObject({ item: RewardApiSchema });
const RedemptionItemApiSchema = z.strictObject({ item: RedemptionApiSchema });
const RedeemResultApiSchema = z.strictObject({
  available: z.number().int(),
  item: RedemptionApiSchema,
});

export type PointsGoalApiType = z.infer<typeof GoalApiSchema>;
export type PointsLedgerApiType = z.infer<typeof PointsLedgerApiSchema>;
export type PointsOverviewApiType = z.infer<typeof PointsOverviewApiSchema>;
export type RedemptionApiType = z.infer<typeof RedemptionApiSchema>;
export type RewardApiType = z.infer<typeof RewardApiSchema>;

export class PointsGoalResultOutput extends createZodDto(PointsGoalResultApiSchema) {}
export class PointsLedgerOutput extends createZodDto(PointsLedgerApiSchema) {}
export class PointsOverviewOutput extends createZodDto(PointsOverviewApiSchema) {}
export class RedeemResultOutput extends createZodDto(RedeemResultApiSchema) {}
export class RedemptionItemOutput extends createZodDto(RedemptionItemApiSchema) {}
export class RewardItemOutput extends createZodDto(RewardItemApiSchema) {}
