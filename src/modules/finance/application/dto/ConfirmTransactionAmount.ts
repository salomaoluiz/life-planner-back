import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  ValueSchema,
} from '@finance/application/dto/FinanceCommon';

// Spec 145 rule 17: the real BRL amount (as on the invoice) of an estimated local-currency row.
export const ConfirmTransactionAmountSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: z.string().min(1),
  // Spec 163 FR 10: the IOF embedded in `value` (BRL cents).
  iofAmount: z.number().int().min(0).optional(),
  today: CalendarDateSchema,
  value: ValueSchema,
});

export type ConfirmTransactionAmountInput = z.input<typeof ConfirmTransactionAmountSchema>;
