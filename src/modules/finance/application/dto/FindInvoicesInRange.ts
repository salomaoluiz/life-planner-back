import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';

export const FindInvoicesInRangeSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  creditCardIds: z.array(z.string()).optional(),
  // Inclusive `YYYY-MM-DD` bounds of the invoice list date.
  from: CalendarDateSchema,
  inbox: z.array(z.custom<InboxProjectionItem>()).optional(),
  ownerIds: z.array(z.string()).optional(),
  to: CalendarDateSchema,
  today: CalendarDateSchema,
});

export type FindInvoicesInRangeInput = z.input<typeof FindInvoicesInRangeSchema>;
