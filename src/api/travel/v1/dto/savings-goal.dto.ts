import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  MAX_BUDGET_AMOUNT,
  MAX_SAVINGS_SOURCES,
  TripSavingsGoalState,
  TripSavingsSourceKind,
} from '@travel/domain/enum';

// Spec 161 section 7. Amounts are BRL cents, percents are basis points. Optional fields are omitted, never null,
// except the ones the spec shows as null.
const SourceApiSchema = z.strictObject({
  accountId: z.uuid().optional(),
  accountType: z.string().optional(),
  archived: z.boolean(),
  assetClass: z.string().optional(),
  assetId: z.uuid().optional(),
  cap: z.number().int().nullable(),
  counted: z.number().int(),
  currency: z.string().optional(),
  id: z.uuid(),
  kind: z.enum(TripSavingsSourceKind),
  name: z.string(),
  rateMissing: z.boolean().optional(),
  value: z.number().int(),
  valueKind: z.string().optional(),
});
const TransferApiSchema = z.strictObject({
  amount: z.number().int(),
  belowNeed: z.boolean().nullable(),
  dayOfMonth: z.number().int(),
  endDate: z.string().nullable(),
  fromAccountName: z.string(),
  nextTransferId: z.uuid().nullable(),
  recurrenceId: z.uuid(),
  toAccountName: z.string(),
});
const GoalApiSchema = z.strictObject({
  alreadyPaid: z.number().int(),
  deadline: z.string(),
  followBudget: z.boolean(),
  id: z.uuid(),
  left: z.number().int(),
  monthsLeft: z.number().int().nullable(),
  percentBp: z.number().int(),
  perMonth: z.number().int().nullable(),
  previousMonth: z.strictObject({ needed: z.number().int(), saved: z.number().int() }).nullable(),
  readOnly: z.boolean(),
  result: z
    .strictObject({
      alreadyPaid: z.number().int(),
      at: z.string(),
      percentBp: z.number().int(),
      saved: z.number().int(),
      total: z.number().int(),
    })
    .nullable(),
  saved: z.number().int(),
  sources: z.array(SourceApiSchema),
  state: z.enum(TripSavingsGoalState),
  target: z.number().int(),
  targetSource: z.enum(['BUDGET', 'FIXED']),
  thisMonth: z.number().int().nullable(),
  transfer: TransferApiSchema.nullable(),
});
const GoalResponseApiSchema = z.strictObject({
  goal: GoalApiSchema.nullable(),
  // An archived family, a CANCELLED or a DONE trip reads but never edits the goal.
  readOnly: z.boolean(),
  transferUnlinked: z.boolean().optional(),
});
const CandidatesApiSchema = z.strictObject({
  accounts: z.array(
    z.strictObject({
      balance: z.number().int(),
      currency: z.string(),
      id: z.uuid(),
      name: z.string(),
      type: z.string(),
    }),
  ),
  assets: z.array(
    z.strictObject({
      assetClass: z.string(),
      id: z.uuid(),
      name: z.string(),
      value: z.number().int(),
    }),
  ),
});

export const GoalQuerySchema = z.object({ today: z.iso.date().optional() });
export const GoalBodySchema = z.strictObject({
  deadline: z.iso.date(),
  followBudget: z.boolean(),
  sources: z
    .array(
      z.strictObject({
        accountId: z.uuid().optional(),
        assetId: z.uuid().optional(),
        capAmount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT).nullable().default(null),
        kind: z.enum(TripSavingsSourceKind),
      }),
    )
    .max(MAX_SAVINGS_SOURCES + 1),
  targetAmount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT).nullable().default(null),
});
export const TransferBodySchema = z.strictObject({ recurrenceId: z.uuid() });

export type CandidatesApiType = z.infer<typeof CandidatesApiSchema>;
export type GoalApiType = z.infer<typeof GoalApiSchema>;
export type GoalResponseApiType = z.infer<typeof GoalResponseApiSchema>;
export type SourceApiType = z.infer<typeof SourceApiSchema>;

export class GoalOutput extends createZodDto(GoalResponseApiSchema) {}
export class SavingsGoalCandidatesOutput extends createZodDto(CandidatesApiSchema) {}
