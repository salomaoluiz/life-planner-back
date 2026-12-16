import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  BudgetCategoryRefusal,
  MAX_BUDGET_AMOUNT,
  MAX_BUDGET_LINES,
  TripBudgetState,
} from '@travel/domain/enum';

// Spec 146 section 7. Amounts are BRL cents, shares are basis points.
const StateSchema = z.enum(TripBudgetState);
const FiguresShape = {
  estimated: z.number().int(),
  planned: z.number().int(),
  spent: z.number().int(),
};
const LineApiSchema = z.strictObject({
  ...FiguresShape,
  amount: z.number().int(),
  categoryId: z.uuid(),
  childHint: z.array(z.uuid()),
  id: z.uuid(),
  inDaily: z.boolean(),
  position: z.number().int(),
  restOfSubtree: z.boolean(),
  state: StateSchema,
  usedBp: z.number().int(),
});
const CategoryLookupSchema = z.strictObject({
  archived: z.boolean(),
  color: z.string(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
});
const BudgetApiSchema = z.strictObject({
  lines: z.array(LineApiSchema),
  otherInDaily: z.boolean(),
  // FR 19: what the budget gives per trip day (the client shows it while planning).
  other: z.strictObject({
    ...FiguresShape,
    amount: z.number().int().nullable(),
    state: StateSchema,
    usedBp: z.number().int().nullable(),
  }),
  perDay: z.strictObject({
    daily: z.number().int(),
    days: z.number().int(),
    total: z.number().int(),
  }),
  total: z.strictObject({
    ...FiguresShape,
    amount: z.number().int(),
    approxMissing: z.number().int(),
    destinationRemaining: z
      .strictObject({
        amount: z.number().int(),
        currency: z.string(),
        rate: z.string(),
        rateDate: z.iso.date(),
      })
      .optional(),
    remaining: z.number().int(),
    state: StateSchema,
    usedBp: z.number().int(),
  }),
  updatedAt: z.iso.datetime(),
});
const BudgetResponseApiSchema = z.strictObject({
  budget: BudgetApiSchema.nullable(),
  // Spec 143 section 4: an archived family reads but never edits.
  lookups: z.strictObject({ categories: z.array(CategoryLookupSchema) }),
  readOnly: z.boolean(),
});
const SuggestionsApiSchema = z.strictObject({
  lookups: z.strictObject({ categories: z.array(CategoryLookupSchema) }),
  pastTrips: z.array(z.uuid()),
  usedInTrip: z.array(z.uuid()),
});
const MovePreviewApiSchema = z.strictObject({
  budgetLinesRemoved: z.number().int(),
  // Spec 161: what the move does to the savings goal.
  savingsSourcesRemoved: z.number().int(),
  savingsTransferUnlinked: z.boolean(),
});

export const BudgetQuerySchema = z.object({ today: z.iso.date().optional() });
export const BudgetBodySchema = z.strictObject({
  lines: z
    .array(
      z.strictObject({
        amount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT),
        categoryId: z.uuid(),
        inDaily: z.boolean().default(true),
      }),
    )
    .max(MAX_BUDGET_LINES),
  otherAmount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT).nullable(),
  otherInDaily: z.boolean().default(true),
});
export const MovePreviewQuerySchema = z.object({ familyId: z.uuid() });

export type BudgetRefusalReason = `${BudgetCategoryRefusal}`;
export type BudgetResponseApiType = z.infer<typeof BudgetResponseApiSchema>;
export type CategoryLookupApiType = z.infer<typeof CategoryLookupSchema>;
export type MovePreviewApiType = z.infer<typeof MovePreviewApiSchema>;
export type SuggestionsApiType = z.infer<typeof SuggestionsApiSchema>;

export class BudgetOutput extends createZodDto(BudgetResponseApiSchema) {}
export class MovePreviewOutput extends createZodDto(MovePreviewApiSchema) {}
export class SuggestionsOutput extends createZodDto(SuggestionsApiSchema) {}
