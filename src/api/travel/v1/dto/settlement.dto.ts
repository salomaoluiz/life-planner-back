import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';

const DaySchema = z.iso.date();
const KeySchema = z.string().min(1).max(80);
const SplitSchema = z.string().regex(/^\d+(\.\d{1,8})?$/);

// Spec 160 section 7: bodies and queries.
const CreateFieldsSchema = {
  accountId: z.uuid().optional(),
  amount: z.number().int().min(1).optional(),
  currency: z.string().length(3).default('BRL'),
  date: DaySchema.optional(),
  financeMode: z.enum(TripSettlementFinanceMode).default(TripSettlementFinanceMode.NONE),
  from: KeySchema,
  fxRate: SplitSchema.optional(),
  kind: z.enum(TripSettlementKind).default(TripSettlementKind.PAYMENT),
  note: z.string().trim().max(200).nullable().optional(),
  to: KeySchema,
  transactionId: z.uuid().optional(),
};

export const CreateSettlementBodySchema = z
  .strictObject(CreateFieldsSchema)
  .superRefine((body, context) => {
    const link = body.financeMode === TripSettlementFinanceMode.LINK;

    if (!link && (body.amount === undefined || body.date === undefined)) {
      context.addIssue({
        code: 'custom',
        message: 'Send the amount and the date',
        path: ['amount'],
      });
    }
    if (link && body.transactionId === undefined) {
      context.addIssue({
        code: 'custom',
        message: 'Send the transaction to link',
        path: ['transactionId'],
      });
    }
    if (body.financeMode === TripSettlementFinanceMode.CREATE && body.accountId === undefined) {
      context.addIssue({ code: 'custom', message: 'Send the account', path: ['accountId'] });
    }
  });
export const UpdateSettlementBodySchema = z
  .strictObject({
    accountId: z.uuid().optional(),
    amount: z.number().int().min(1).optional(),
    currency: z.string().length(3).optional(),
    date: DaySchema.optional(),
    financeMode: z.enum(TripSettlementFinanceMode).optional(),
    from: KeySchema.optional(),
    fxRate: SplitSchema.optional(),
    note: z.string().trim().max(200).nullable().optional(),
    to: KeySchema.optional(),
    transactionId: z.uuid().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field' });
export const WaiveBodySchema = z.strictObject({ group: KeySchema });
export const SettlementsQuerySchema = z.object({
  cursor: z.string().max(120).optional(),
  travelerId: z.uuid().optional(),
});
export const LinkCandidatesQuerySchema = z.object({
  currency: z.string().length(3).default('BRL'),
  date: DaySchema,
  direction: z.enum(['IN', 'OUT']),
});

export const SettlementSummaryOutputSchema = z.strictObject({
  allSettled: z.boolean(),
  count: z.number().int(),
  last: z
    .strictObject({
      amountBrl: z.number().int(),
      date: DaySchema,
      from: z.string().nullable(),
      id: z.string(),
      to: z.string().nullable(),
    })
    .nullable(),
  leftToSettle: z.number().int(),
  paid: z.number().int(),
  received: z.number().int(),
  suggestion: z.array(
    z.strictObject({ amount: z.number().int(), from: z.string(), to: z.string() }),
  ),
});
const SettlementOutputSchema = z.strictObject({
  amount: z.number().int(),
  amountBrl: z.number().int(),
  canEdit: z.boolean(),
  currency: z.string(),
  date: DaySchema,
  financeMode: z.enum(TripSettlementFinanceMode),
  from: z.string().nullable(),
  fromTravelerIds: z.array(z.string()),
  fxRate: z.string().nullable(),
  fxRateSource: z.string().nullable(),
  id: z.string(),
  internal: z.boolean(),
  kind: z.enum(TripSettlementKind),
  note: z.string().nullable(),
  overpaid: z.boolean().optional(),
  to: z.string().nullable(),
  toTravelerIds: z.array(z.string()),
  transaction: z
    .strictObject({
      accountId: z.string().nullable(),
      accountName: z.string().nullable(),
      id: z.string(),
      redacted: z.boolean(),
    })
    .nullable(),
});
export const SettlementsOutputSchema = z.strictObject({
  items: z.array(SettlementOutputSchema),
  nextCursor: z.string().nullable(),
});
export const CandidatesOutputSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      accountId: z.string(),
      categoryId: z.string(),
      date: DaySchema,
      description: z.string(),
      id: z.string(),
      value: z.number().int(),
    }),
  ),
  lookups: z.strictObject({
    accounts: z.record(z.string(), z.strictObject({ name: z.string() })),
    categories: z.record(z.string(), z.strictObject({ name: z.string() })),
  }),
});
export const SettlementItemOutputSchema = z.looseObject({
  item: SettlementOutputSchema,
  split: z.any(),
});
export const SettlementsWaivedOutputSchema = z.looseObject({
  items: z.array(SettlementOutputSchema),
  split: z.any(),
});

export type CreateSettlementBody = z.infer<typeof CreateSettlementBodySchema>;
export type SettlementApiType = z.infer<typeof SettlementOutputSchema>;
export type SettlementsApiType = z.infer<typeof SettlementsOutputSchema>;
export type UpdateSettlementBody = z.infer<typeof UpdateSettlementBodySchema>;

export class SettlementCandidatesOutput extends createZodDto(CandidatesOutputSchema) {}
export class SettlementItemOutput extends createZodDto(SettlementItemOutputSchema) {}
export class SettlementsOutput extends createZodDto(SettlementsOutputSchema) {}
export class SettlementsWaivedOutput extends createZodDto(SettlementsWaivedOutputSchema) {}
