import { z } from 'zod';

import { AccessibleOwnersSchema } from '@finance/application/dto/FinanceCommon';

// Spec 165: list/count of the "To record" inbox, narrowed to the accessible owners (all when ownerIds is absent).
export const GetInboxItemsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerIds: z.array(z.string().min(1)).optional(),
});
export type GetInboxCountInput = z.input<typeof GetInboxItemsSchema>;
export type GetInboxItemsInput = z.input<typeof GetInboxItemsSchema>;

// Discard/restore target one item; the caller must be able to read its owner and the owner must be writable.
export const InboxItemScopeSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: z.string().min(1),
});
export type InboxItemScopeInput = z.input<typeof InboxItemScopeSchema>;

export const DiscardInboxItemSchema = InboxItemScopeSchema.extend({
  userId: z.string().min(1),
});
export type DiscardInboxItemInput = z.input<typeof DiscardInboxItemSchema>;

export const CleanupInboxSchema = z.object({
  now: z.date().optional(),
});
export type CleanupInboxInput = z.input<typeof CleanupInboxSchema>;
