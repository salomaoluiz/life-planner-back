import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';

export const GetCreditCardsOverviewSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  inbox: z.array(z.custom<InboxProjectionItem>()).optional(),
  ownerIds: z.array(z.string()).optional(),
  today: CalendarDateSchema,
});

export type GetCreditCardsOverviewInput = z.input<typeof GetCreditCardsOverviewSchema>;
