import { z } from 'zod';

import { CalendarDateSchema } from '@finance/application/dto/FinanceCommon';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';

export const AttachAccountBalancesSchema = z.object({
  accounts: z.array(z.custom<AccountEntity>()),
  // Spec 166: open "To record" items already read for the request (none = not counted).
  inbox: z.array(z.custom<InboxProjectionItem>()).optional(),
  today: CalendarDateSchema,
});

export type AttachAccountBalancesInput = z.input<typeof AttachAccountBalancesSchema>;
