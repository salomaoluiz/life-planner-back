import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CalendarDateApiSchema,
  CurrencyApiSchema,
  OwnerIdApiSchema,
  OwnerTypeApiSchema,
} from '@api/finance/v1/dto/finance-fields';
import { FinanceInboxKind, FinanceInboxSource } from '@finance/domain/enum';

// Spec 165 section 7: one item of the "To record" inbox.
export const InboxItemApiSchema = z.object({
  accountId: z.uuid().nullable(),
  amount: z.number().int(),
  categoryId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  creditCardId: z.uuid().nullable(),
  currency: CurrencyApiSchema,
  date: CalendarDateApiSchema,
  description: z.string(),
  // Spec 167: the financing of a FINANCING item and the numbers of its record panel.
  financing: z
    .object({
      amortization: z.number().int(),
      color: z.string().nullable(),
      fees: z.number().int(),
      icon: z.string().nullable(),
      id: z.uuid(),
      interest: z.number().int(),
      mode: z.enum(['REDUCE_INSTALLMENT', 'REDUCE_TERM']),
      month: z.string(),
      name: z.string(),
    })
    .optional(),
  financingId: z.uuid().optional(),
  id: z.uuid(),
  kind: z.enum(FinanceInboxKind),
  missingFxCount: z.number().int(),
  month: CalendarDateApiSchema.nullable(),
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
  source: z.enum(FinanceInboxSource),
  sourceText: z.string().nullable(),
  tokenName: z.string().nullable(),
});

// Spec 166: an item as it counts in a projected number.
export const InboxProjectedItemApiSchema = InboxItemApiSchema.extend({
  countsInBalance: z.boolean(),
});

export const InboxListApiSchema = z.object({
  count: z.number().int(),
  items: z.array(InboxItemApiSchema),
});

export const InboxCountApiSchema = z.object({
  count: z.number().int(),
});

// Spec 165 FR 27: POST /finance/inbox (token-only) answers 201 for a new item or 200 for a duplicate.
export const InboxExternalCreateApiSchema = z.object({
  id: z.uuid(),
  message: z.string(),
});

export type InboxItemApi = z.infer<typeof InboxItemApiSchema>;
export type InboxProjectedItemApi = z.infer<typeof InboxProjectedItemApiSchema>;

export class InboxCountOutput extends createZodDto(InboxCountApiSchema) {}
export class InboxExternalCreateOutput extends createZodDto(InboxExternalCreateApiSchema) {}
export class InboxItemOutput extends createZodDto(InboxItemApiSchema) {}
export class InboxListOutput extends createZodDto(InboxListApiSchema) {}
