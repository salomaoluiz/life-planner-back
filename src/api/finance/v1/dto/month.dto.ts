import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { DailyBalancesApiSchema } from '@api/finance/v1/dto/account.dto';
import { CurrencyApiSchema } from '@api/finance/v1/dto/finance-fields';
import {
  InboxProjectedItemApiSchema,
  InboxProjectedUpcomingApiSchema,
} from '@api/finance/v1/dto/inbox.dto';
import { InvoiceDetailApiSchema } from '@api/finance/v1/dto/invoice.dto';
import { ProjectedOccurrenceApiSchema } from '@api/finance/v1/dto/recurrence.dto';
import {
  TransactionItemApiSchema,
  TransactionLookupsApiSchema,
} from '@api/finance/v1/dto/transaction.dto';
import {
  IdListQuerySchema,
  OwnerIdQuerySchema,
  SearchQuerySchema,
  TodayQuerySchema,
} from '@api/finance/v1/finance-query';
import { InvoiceMonthSchema } from '@finance/application/dto/FinanceCommon';

// Spec 080: the month is the period, so the filters of spec 045 come without `from`/`to`.
export const MonthQuerySchema = z
  .object({
    accountId: IdListQuerySchema,
    categoryId: IdListQuerySchema,
    creditCardId: IdListQuerySchema,
    currency: CurrencyApiSchema.optional(),
    // Spec 172: language of the descriptions of the upcoming rows of a month after the current one.
    locale: z.enum(['en-US', 'pt-BR']).optional(),
    month: InvoiceMonthSchema,
    ownerId: OwnerIdQuerySchema,
    paid: z.enum(['true', 'false']).optional(),
    q: SearchQuerySchema,
    tagId: IdListQuerySchema,
  })
  .extend(TodayQuerySchema.shape)
  .strict();

export const MonthSummaryApiSchema = z.object({
  currency: CurrencyApiSchema,
  expense: z.number().int(),
  // Spec 166: only when the month has open "To record" items.
  inboxCount: z.number().int().optional(),
  inboxExpense: z.number().int().optional(),
  inboxIncome: z.number().int().optional(),
  income: z.number().int(),
  projectedExpense: z.number().int(),
  projectedIncome: z.number().int(),
  toPay: z.number().int(),
  toReceive: z.number().int(),
});

export const MonthApiSchema = z.object({
  dailyBalances: DailyBalancesApiSchema,
  // Spec 166 FR 15: the open items of the month that follow the filters (only when there are any).
  inbox: z
    .array(z.union([InboxProjectedItemApiSchema, InboxProjectedUpcomingApiSchema]))
    .optional(),
  invoices: z.array(InvoiceDetailApiSchema),
  lookups: TransactionLookupsApiSchema,
  month: z.string(),
  projections: z.array(ProjectedOccurrenceApiSchema),
  rows: z.object({
    items: z.array(TransactionItemApiSchema),
    nextCursor: z.string().nullable(),
  }),
  summary: MonthSummaryApiSchema,
});

export type MonthOutputShape = z.infer<typeof MonthApiSchema>;
export type MonthQuery = z.infer<typeof MonthQuerySchema>;

export class MonthOutput extends createZodDto(MonthApiSchema) {}
