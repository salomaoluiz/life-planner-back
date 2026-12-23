import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';
import { SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';

// Spec 166: the open "To record" items that count as projected values for one request.
export const GetInboxProjectionSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  // Items are BRL: any other currency view ignores them (FR 22).
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
  // Spec 172: also project the upcoming items (months after the current one) when the request reaches them.
  includeUpcoming: z.boolean().optional(),
  // `false` is the switch "Include To record" turned off: nothing is read.
  includeInbox: z.boolean().optional(),
  // Spec 172: language of the descriptions of the upcoming items.
  locale: z.enum(['en-US', 'pt-BR']).optional(),
  ownerIds: z.array(z.string()).optional(),
  today: CalendarDateSchema,
  // Spec 172: the last day the request reads; upcoming items are read only when it is after the current month.
  until: CalendarDateSchema.optional(),
});
export type GetInboxProjectionInput = z.input<typeof GetInboxProjectionSchema>;
