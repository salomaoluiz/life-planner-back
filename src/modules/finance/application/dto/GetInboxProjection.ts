import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';
import { SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';

// Spec 166: the open "To record" items that count as projected values for one request.
export const GetInboxProjectionSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  // Items are BRL: any other currency view ignores them (FR 22).
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
  // `false` is the switch "Include To record" turned off: nothing is read.
  includeInbox: z.boolean().optional(),
  ownerIds: z.array(z.string()).optional(),
  today: CalendarDateSchema,
});
export type GetInboxProjectionInput = z.input<typeof GetInboxProjectionSchema>;
