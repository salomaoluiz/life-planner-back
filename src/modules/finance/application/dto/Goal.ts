import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  IconColorSchema,
  IconSchema,
  InvoiceMonthSchema,
  NotesSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
} from '@finance/application/dto/FinanceCommon';

// R$ 100.000.000,00 in cents (spec 168 FR 1).
export const GOAL_MAX_TARGET = 10000000000;
export const GOAL_MAX_YEARS_AHEAD = 30;
export const GoalLocaleSchema = z.enum(['en-US', 'pt-BR']);
export const GoalStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);
const GoalSourceSchema = z
  .object({
    accountId: z.string().min(1).optional(),
    assetId: z.string().min(1).optional(),
    cap: z.number().int().min(1).max(GOAL_MAX_TARGET).nullish(),
    kind: z.enum(['ACCOUNT', 'ASSET']),
    mode: z.enum(['WHOLE_BALANCE', 'SINCE_START']).optional(),
  })
  .superRefine((value, ctx) => {
    const account = value.accountId !== undefined;
    const asset = value.assetId !== undefined;

    if (value.kind === 'ACCOUNT' ? !account || asset : !asset || account) {
      ctx.addIssue({ code: 'custom', message: 'A source is an account or an asset' });
    }
    if (value.kind === 'ASSET' && value.mode !== undefined && value.mode !== 'WHOLE_BALANCE') {
      ctx.addIssue({ code: 'custom', message: 'An asset always counts its whole value' });
    }
  });

// Spec 168 FR 1: the form of a goal (sources 1-10 in the order of the form).
const GoalFormShape = {
  color: IconColorSchema.nullish(),
  deadlineMonth: InvoiceMonthSchema,
  icon: IconSchema.nullish(),
  itemDay: z.number().int().min(1).max(31).default(1),
  name: z.string().trim().min(1).max(60),
  notes: NotesSchema.optional(),
  originAccountId: z.string().min(1).nullish(),
  sources: z.array(GoalSourceSchema).max(10),
  target: z.number().int().min(1).max(GOAL_MAX_TARGET),
};
const ActorShape = {
  accessibleOwners: AccessibleOwnersSchema,
  locale: GoalLocaleSchema.default('pt-BR'),
  today: CalendarDateSchema,
  userId: z.string().min(1),
};

export const CreateGoalSchema = z.object({
  ...GoalFormShape,
  ...ActorShape,
  // The favorite account of the user (094): the default origin when the form sends none.
  favoriteAccountId: z.string().min(1).optional(),
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
});
export type CreateGoalInput = z.input<typeof CreateGoalSchema>;

export const PreviewGoalSchema = z.object({
  ...GoalFormShape,
  accessibleOwners: AccessibleOwnersSchema,
  goalId: z.string().min(1).optional(),
  // The preview runs while the form is still being typed, so the name is not required.
  name: z.string().optional(),
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
  today: CalendarDateSchema,
});
export type PreviewGoalInput = z.input<typeof PreviewGoalSchema>;

export const UpdateGoalSchema = z.object({
  ...ActorShape,
  archived: z.boolean().optional(),
  color: GoalFormShape.color,
  deadlineMonth: GoalFormShape.deadlineMonth.optional(),
  icon: GoalFormShape.icon,
  id: z.string().min(1),
  itemDay: z.number().int().min(1).max(31).optional(),
  name: GoalFormShape.name.optional(),
  notes: NotesSchema.optional(),
  originAccountId: GoalFormShape.originAccountId,
  sources: GoalFormShape.sources.optional(),
  target: GoalFormShape.target.optional(),
});
export type UpdateGoalInput = z.input<typeof UpdateGoalSchema>;

export const GoalScopeSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: z.string().min(1),
  today: CalendarDateSchema,
});
export type GoalScopeInput = z.input<typeof GoalScopeSchema>;

export const GetGoalsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerIds: z.array(z.string().min(1)).optional(),
  status: GoalStatusSchema.default('ACTIVE'),
  today: CalendarDateSchema,
});
export type GetGoalsInput = z.input<typeof GetGoalsSchema>;

// Recalculation after a write that changes what a goal counts (goal ids; unknown ids are ignored).
export const SyncGoalItemsSchema = z.object({
  goalIds: z.array(z.string().min(1)),
  locale: GoalLocaleSchema.optional(),
  today: CalendarDateSchema,
});
export type SyncGoalItemsInput = z.input<typeof SyncGoalItemsSchema>;

// The monthly job (no owners) and the gated materialization of reads (the readable owners).
export const MaterializeGoalItemsSchema = z.object({
  owners: AccessibleOwnersSchema.optional(),
  today: CalendarDateSchema,
});
export type MaterializeGoalItemsInput = z.input<typeof MaterializeGoalItemsSchema>;

// Spec 168 FR 17: a transfer or an operation recorded from a GOAL item (the same account of the caller).
export const AssertGoalItemSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: z.string().min(1),
  // The kind of write: an investment operation must be a BUY.
  operation: z.enum(['BUY', 'OTHER', 'TRANSFER']).optional(),
});
export type AssertGoalItemInput = z.input<typeof AssertGoalItemSchema>;
