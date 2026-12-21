import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  InvoiceMonthSchema,
  PreloadedSchema,
} from '@finance/application/dto/FinanceCommon';
import { SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';

export const GetDailyBalancesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  // Spec 103: only the accounts and cards in this currency; every currency when omitted.
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
  // Spec 166: open "To record" items already read for the request (none = not counted).
  inbox: z.array(z.custom<InboxProjectionItem>()).optional(),
  month: InvoiceMonthSchema,
  ownerIds: z.array(z.string()).optional(),
  // Spec 083: unfiltered accounts and cards of the same narrowed owners, when the caller already read them.
  preloaded: PreloadedSchema,
  today: CalendarDateSchema,
  // Spec 053: the last month of the range (default: `month`).
  untilMonth: InvoiceMonthSchema.optional(),
});

export type GetDailyBalancesInput = z.input<typeof GetDailyBalancesSchema>;
