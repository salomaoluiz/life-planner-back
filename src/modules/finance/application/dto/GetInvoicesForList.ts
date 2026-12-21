import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  InvoiceMonthSchema,
  PreloadedSchema,
  TransactionFilterSchema,
} from '@finance/application/dto/FinanceCommon';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';

// Exactly one of `month` or the `from`/`to` period of the filter selects the invoices (spec 045 §7).
export const GetInvoicesForListSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    filter: TransactionFilterSchema.optional(),
    inbox: z.array(z.custom<InboxProjectionItem>()).optional(),
    month: InvoiceMonthSchema.optional(),
    ownerIds: z.array(z.string()).optional(),
    preloaded: PreloadedSchema,
    today: CalendarDateSchema,
  })
  .refine((value) => (value.month === undefined) !== (value.filter?.from === undefined), {
    message: 'Send either month or from and to',
  });

export type GetInvoicesForListInput = z.input<typeof GetInvoicesForListSchema>;
