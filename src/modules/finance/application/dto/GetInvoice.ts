import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  InvoiceMonthSchema,
} from '@finance/application/dto/FinanceCommon';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';

export const GetInvoiceSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  creditCardId: z.string().min(1),
  inbox: z.array(z.custom<InboxProjectionItem>()).optional(),
  invoiceMonth: InvoiceMonthSchema,
  today: CalendarDateSchema,
});

export type GetInvoiceInput = z.input<typeof GetInvoiceSchema>;
