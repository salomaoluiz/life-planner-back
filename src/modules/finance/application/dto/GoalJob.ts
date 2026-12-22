import { z } from 'zod';

import { CalendarDateSchema } from '@finance/application/dto/FinanceCommon';

// Spec 168 FR 20, 23: the past months of the goals (every goal when `goalIds` is absent: the monthly job).
export const FreezeGoalMonthsSchema = z.object({
  goalIds: z.array(z.string().min(1)).optional(),
  today: CalendarDateSchema,
});
export type FreezeGoalMonthsInput = z.input<typeof FreezeGoalMonthsSchema>;
