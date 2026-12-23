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
  // Spec 168: the asset a CONTRIBUTION item buys.
  assetId: z.uuid().optional(),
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
      // Spec 171: the fixed installment in force this month (null: SAC).
      installmentAmount: z.number().int().nullable(),
      interest: z.number().int(),
      mode: z.enum(['REDUCE_INSTALLMENT', 'REDUCE_TERM']),
      month: z.string(),
      name: z.string(),
      termKind: z.enum(['FIXED_INSTALLMENT', 'SAC']),
    })
    .optional(),
  financingId: z.uuid().optional(),
  // Spec 168: the goal of a GOAL item and the numbers of its record panel (the sources feed the "Guardar em" toggle).
  goal: z
    .object({
      cameIn: z.number().int(),
      color: z.string().nullable(),
      icon: z.string().nullable(),
      id: z.uuid(),
      month: z.string(),
      name: z.string(),
      needed: z.number().int(),
      sources: z.array(
        z.object({ id: z.uuid(), kind: z.enum(['ACCOUNT', 'ASSET']), name: z.string() }),
      ),
    })
    .optional(),
  goalId: z.uuid().optional(),
  id: z.uuid(),
  kind: z.enum(FinanceInboxKind),
  missingFxCount: z.number().int(),
  month: CalendarDateApiSchema.nullable(),
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
  source: z.enum(FinanceInboxSource),
  sourceText: z.string().nullable(),
  // Spec 168: the account a TRANSFER item goes into.
  toAccountId: z.uuid().optional(),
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
