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

// Spec 172: an item of a month after the current one, computed on read (it has no row, so no id).
export const UpcomingSourceApiSchema = z.enum(['FINANCING', 'GOAL', 'REINVESTMENT']);
export const UpcomingItemApiSchema = z.object({
  accountId: z.uuid().nullable(),
  amount: z.number().int(),
  assetId: z.uuid().nullable(),
  categoryId: z.uuid().nullable(),
  date: CalendarDateApiSchema,
  description: z.string(),
  estimated: z.boolean(),
  financing: z
    .object({
      amortization: z.number().int(),
      fees: z.number().int(),
      interest: z.number().int(),
    })
    .optional(),
  key: z.string(),
  // EXPENSE (financing, reinvestment), TRANSFER or CONTRIBUTION (goal); never INCOME.
  kind: z.enum(FinanceInboxKind),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  originId: z.uuid(),
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
  source: UpcomingSourceApiSchema,
  toAccountId: z.uuid().nullable(),
});
export const UpcomingOriginApiSchema = z.object({
  amount: z.number().int(),
  color: z.string().nullable(),
  count: z.number().int(),
  current: z.object({
    inboxItemId: z.uuid().nullable(),
    month: z.string(),
    state: z.enum(['DISCARDED', 'NONE', 'OPEN', 'RECORDED']),
  }),
  estimated: z.boolean(),
  firstMonth: z.string().nullable(),
  icon: z.string().nullable(),
  lastMonth: z.string().nullable(),
  name: z.string().nullable(),
  next: z
    .object({ amount: z.number().int(), date: CalendarDateApiSchema, key: z.string() })
    .nullable(),
  originId: z.uuid(),
  ownerId: OwnerIdApiSchema,
  source: UpcomingSourceApiSchema,
});
const UpcomingBySourceApiSchema = z.object({
  FINANCING: z.number().int(),
  GOAL: z.number().int(),
  REINVESTMENT: z.number().int(),
});
export const InboxUpcomingApiSchema = z.object({
  from: z.string(),
  fxMissingCount: z.number().int(),
  items: z.array(UpcomingItemApiSchema),
  origins: z.array(UpcomingOriginApiSchema),
  to: z.string(),
  totals: z.object({
    amount: z.number().int(),
    byMonth: z.array(
      z.object({
        amount: z.number().int(),
        bySource: UpcomingBySourceApiSchema,
        count: z.number().int(),
        month: z.string(),
      }),
    ),
    bySource: UpcomingBySourceApiSchema,
    count: z.number().int(),
  }),
});
// Spec 172: the upcoming item as it counts in a projected number (month `inbox`): no `id`, `upcoming: true`.
export const InboxProjectedUpcomingApiSchema = UpcomingItemApiSchema.extend({
  countsInBalance: z.boolean(),
  upcoming: z.literal(true),
});

export const InboxListApiSchema = z.object({
  count: z.number().int(),
  items: z.array(InboxItemApiSchema),
  // Spec 172: the origins with upcoming items (or an open item), without the items.
  upcomingOrigins: z.array(UpcomingOriginApiSchema),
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
export type InboxProjectedUpcomingApi = z.infer<typeof InboxProjectedUpcomingApiSchema>;
export type InboxUpcomingApi = z.infer<typeof InboxUpcomingApiSchema>;
export type UpcomingOriginApi = z.infer<typeof UpcomingOriginApiSchema>;

export class InboxCountOutput extends createZodDto(InboxCountApiSchema) {}
export class InboxExternalCreateOutput extends createZodDto(InboxExternalCreateApiSchema) {}
export class InboxItemOutput extends createZodDto(InboxItemApiSchema) {}
export class InboxListOutput extends createZodDto(InboxListApiSchema) {}
export class InboxUpcomingOutput extends createZodDto(InboxUpcomingApiSchema) {}

// Spec 172: `GET /finance/inbox/upcoming` query. `originId` needs a `source` (for REINVESTMENT it is the owner id).
export const UpcomingInboxQuerySchema = z
  .object({
    locale: z.enum(['en-US', 'pt-BR']).optional(),
    months: z.coerce.number().int().min(1).max(12).default(12),
    originId: z.uuid().optional(),
    ownerId: z.union([z.uuid(), z.array(z.uuid())]).optional(),
    source: UpcomingSourceApiSchema.optional(),
    today: CalendarDateApiSchema.optional(),
  })
  .refine((value) => value.originId === undefined || value.source !== undefined, {
    message: 'originId needs a source',
    path: ['originId'],
  });
export type UpcomingInboxQuery = z.infer<typeof UpcomingInboxQuerySchema>;
