import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';

// Spec 172: the "To record" items of the months after the current one, computed on read (never stored).
export const GetUpcomingInboxItemsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  locale: z.enum(['en-US', 'pt-BR']).default('pt-BR'),
  months: z.number().int().min(1).max(12).default(12),
  // `REINVESTMENT` origins use the owner id.
  originId: z.string().min(1).optional(),
  ownerIds: z.array(z.string().min(1)).optional(),
  source: z.enum(['FINANCING', 'GOAL', 'REINVESTMENT']).optional(),
  today: CalendarDateSchema,
});
export type GetUpcomingInboxItemsInput = z.input<typeof GetUpcomingInboxItemsSchema>;
