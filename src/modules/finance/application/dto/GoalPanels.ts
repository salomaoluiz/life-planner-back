import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';

export const GoalItemPanelsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  goalIds: z.array(z.string().min(1)),
  today: CalendarDateSchema,
});
export type GoalItemPanelsInput = z.input<typeof GoalItemPanelsSchema>;

// Spec 168 FR 19: "Pular este mês" / "Desfazer" keep the `skipped` flag of the month row; undoing recalculates the item.
export const SkipGoalMonthSchema = z.object({
  goalId: z.string().min(1),
  locale: z.enum(['en-US', 'pt-BR']).optional(),
  // `YYYY-MM-01`
  month: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  skipped: z.boolean(),
  today: CalendarDateSchema,
});
export type SkipGoalMonthInput = z.input<typeof SkipGoalMonthSchema>;
