import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// Spec 163 section 7: money in minor units (BRL cents unless stated), rates as decimal strings with 6 places. A part
// that failed to read is `null`, never an error of the whole response.
const DaySchema = z.iso.date();
const GroupSchema = z.strictObject({
  accountId: z.uuid().optional(),
  closingDate: DaySchema.optional(),
  count: z.number().int(),
  creditCardId: z.uuid().optional(),
  dueDate: DaySchema.optional(),
  estimatedBrl: z.number().int(),
  invoiceMonth: z.string().optional(),
  key: z.string(),
  kind: z.enum(['ACCOUNT', 'CARD']),
  name: z.string(),
  state: z.enum(['CLOSED', 'OPEN', 'PAID']).optional(),
});
const RowSchema = z.strictObject({
  date: DaySchema,
  description: z.string(),
  fxRate: z.string().nullable(),
  id: z.uuid(),
  invoicePaid: z.boolean(),
  originalAmount: z.number().int().nullable(),
  originalCurrency: z.string().nullable(),
  value: z.number().int(),
});

export const ClosingQuerySchema = z.strictObject({ today: DaySchema.optional() });
export const ClosingViewApiSchema = z.strictObject({
  available: z.literal(true),
  bookingsLeftToPay: z
    .strictObject({
      count: z.number().int(),
      first: z
        .strictObject({
          bookingId: z.uuid(),
          currency: z.string(),
          leftToPay: z.number().int(),
          title: z.string(),
        })
        .nullable(),
    })
    .nullable(),
  closedAt: z.string().nullable(),
  estimated: z.strictObject({
    count: z.number().int(),
    estimatedBrl: z.number().int(),
    groups: z.array(GroupSchema),
    others: z.array(
      z.strictObject({ count: z.number().int(), name: z.string(), userId: z.uuid() }),
    ),
    othersCount: z.number().int(),
  }),
  iofBp: z.number().int(),
  leftovers: z.array(
    z.strictObject({
      accountId: z.uuid(),
      amount: z.number().int(),
      brl: z.number().int(),
      currency: z.string(),
      name: z.string(),
    }),
  ),
  pendingTotal: z.number().int(),
  readOnly: z.boolean(),
  settlements: z
    .strictObject({
      pending: z.boolean(),
      summary: z
        .strictObject({
          amount: z.number().int(),
          debtorName: z.string(),
          householdOwes: z.boolean(),
          moreCount: z.number().int(),
        })
        .nullable(),
    })
    .nullable(),
  status: z.string(),
  summary: z.strictObject({
    budget: z
      .strictObject({ amount: z.number().int(), state: z.string(), usedBp: z.number().int() })
      .nullable(),
    estimatesMayChange: z.number().int(),
    exchangeResult: z.strictObject({ brl: z.number().int() }).nullable(),
    iofPaid: z.number().int(),
    savingsGoal: z.strictObject({ reachedBp: z.number().int(), state: z.string() }).nullable(),
    totalBrl: z.number().int().nullable(),
  }),
  unpaid: z.strictObject({
    count: z.number().int(),
    first: z
      .strictObject({
        description: z.string(),
        transactionId: z.uuid(),
        value: z.number().int(),
      })
      .nullable(),
  }),
});
export const ClosingGroupApiSchema = z.strictObject({
  averageRate: z.string().nullable(),
  group: GroupSchema,
  iofBp: z.number().int(),
  rows: z.array(RowSchema),
});
export const PreferenceBodySchema = z.strictObject({ iofBp: z.number().int().min(0).max(2000) });

export type ClosingGroupApiType = z.infer<typeof ClosingGroupApiSchema>;
export type ClosingViewApiType = z.infer<typeof ClosingViewApiSchema>;

export class ClosingGroupOutput extends createZodDto(ClosingGroupApiSchema) {}
export class ClosingViewOutput extends createZodDto(ClosingViewApiSchema) {}
export class PreferenceBody extends createZodDto(PreferenceBodySchema) {}
