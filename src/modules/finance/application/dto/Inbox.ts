import { z } from 'zod';

import { AccessibleOwnersSchema } from '@finance/application/dto/FinanceCommon';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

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

// Spec 165 FR 24-29: external create through a scoped token. The raw fields are validated by the use case so every
// refusal answers 422 with a one-line localized message (not a generic 400 validation error).
export const CreateExternalInboxItemSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  amount: z.unknown(),
  date: z.string().optional(),
  defaultAccountId: z.string().nullish(),
  defaultCreditCardId: z.string().nullish(),
  description: z.unknown(),
  kind: z.unknown().optional(),
  locale: z.enum(['en-US', 'pt-BR']),
  now: z.date().optional(),
  owner: z.enum(OwnerType),
  ownerId: z.string().min(1),
  source: z.unknown().optional(),
  today: z.string().min(1),
  tokenId: z.string().min(1),
  userId: z.string().min(1),
});
export type CreateExternalInboxItemInput = z.input<typeof CreateExternalInboxItemSchema>;
export interface CreateExternalInboxItemResult {
  duplicate: boolean;
  id: string;
  message: string;
}
