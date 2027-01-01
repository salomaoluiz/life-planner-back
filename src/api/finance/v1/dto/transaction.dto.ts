import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CalendarDateApiSchema,
  CurrencyApiSchema,
  DescriptionApiSchema,
  FrequencyApiSchema,
  hasAtLeastOneField,
  IconColorApiSchema,
  NotesApiSchema,
  OwnerIdApiSchema,
  OwnerTypeApiSchema,
  TagNamesApiSchema,
  TransactionTypeApiSchema,
  ValueApiSchema,
} from '@api/finance/v1/dto/finance-fields';
import { TagRefApiSchema } from '@api/finance/v1/dto/tag.dto';
import { InvoiceMonthSchema } from '@finance/application/dto/FinanceCommon';
import {
  InstallmentEditScope,
  SystemCategoryKey,
  TransactionExternalLock,
} from '@finance/domain/enum';
import { FX_RATE_SOURCES } from '@finance/domain/service/LocalAmount';

const TransactionFieldsSchema = z.object({
  accountId: z.uuid(),
  categoryId: z.uuid(),
  creditCardId: z.uuid(),
  date: CalendarDateApiSchema,
  description: DescriptionApiSchema,
  // Spec 095: card purchases only (installment rows with `scope`).
  invoiceMonth: InvoiceMonthSchema,
  notes: NotesApiSchema,
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
  // Account rows only: omitted on create → paid when dated up to `today` (spec 033).
  paid: z.boolean(),
  // Spec 043: tag names, resolved (or created) in the owner. `[]` removes all; omitted leaves them.
  tags: TagNamesApiSchema,
  type: TransactionTypeApiSchema,
  value: ValueApiSchema,
});

// Spec 145: the amount typed in the trip currency; `value` must equal amount × rate (422 LOCAL_AMOUNT_MISMATCH).
export const LocalAmountApiSchema = z.strictObject({
  fxRate: z.string(),
  fxRateSource: z.enum(FX_RATE_SOURCES),
  originalAmount: z.number().int().positive(),
  originalCurrency: CurrencyApiSchema,
});
export const LocalAmountPatchApiSchema = z.strictObject({
  fxRate: z.string().optional(),
  originalAmount: z.number().int().positive().optional(),
});

// Exactly one of accountId / creditCardId: a card purchase has no account (spec 029).
export const CreateTransactionApiSchema = TransactionFieldsSchema.partial({
  accountId: true,
  creditCardId: true,
  invoiceMonth: true,
  notes: true,
  paid: true,
  tags: true,
})
  .extend({
    currency: CurrencyApiSchema.optional(),
    // Spec 165 FR 6: records this "To record" item in the same transaction (409 INBOX_ITEM_NOT_OPEN when not OPEN).
    inboxItemId: z.uuid().optional(),
    local: LocalAmountApiSchema.optional(),
    projected: z.boolean().optional(),
    tripBookingId: z.uuid().optional(),
    tripId: z.uuid().optional(),
  })
  .refine((value) => (value.accountId === undefined) !== (value.creditCardId === undefined), {
    message: 'Send either accountId or creditCardId',
  });

// Spec 096 FR 4: the real charge of a projected card purchase.
export const ConfirmTransactionApiSchema = z.strictObject({
  date: CalendarDateApiSchema,
  invoiceMonth: InvoiceMonthSchema.optional(),
  value: ValueApiSchema,
});

// Spec 145 rule 17: the real BRL amount of an estimated row.
export const ConfirmAmountApiSchema = z.strictObject({
  // Spec 163 FR 10: the IOF embedded in `value` (BRL cents), stored apart.
  iofAmount: z.number().int().min(0).optional(),
  value: ValueApiSchema,
});

// Spec 163 FR 11: one invoice at once; exactly one of `base` / `rate` / `accept` per item.
export const ConfirmAmountsApiSchema = z.strictObject({
  iofBp: z.number().int().min(0).max(2000).optional(),
  items: z
    .array(
      z
        .strictObject({
          accept: z.literal(true).optional(),
          base: z.number().int().positive().optional(),
          id: z.uuid(),
          rate: z
            .string()
            .regex(/^\d{1,6}(\.\d{1,6})?$/)
            .optional(),
        })
        .refine(
          (item) =>
            [item.accept, item.base, item.rate].filter((field) => field !== undefined).length === 1,
          { message: 'Send exactly one of base, rate or accept' },
        ),
    )
    .min(1)
    .max(200),
});

export const UpdateTransactionApiSchema = TransactionFieldsSchema.partial()
  .extend({
    // Spec 167 FR 26: `null` unlinks the row from its financing.
    financingId: z.null().optional(),
    local: LocalAmountPatchApiSchema.optional(),
    scope: z.enum(InstallmentEditScope).optional(),
  })
  .strict()
  .refine((value) => value.accountId === undefined || value.creditCardId === undefined, {
    message: 'Send either accountId or creditCardId',
  })
  .refine(hasAtLeastOneField, { message: 'At least one field is required' });

export const TransactionApiSchema = z.object({
  account: z.object({ icon: z.string(), id: z.uuid(), name: z.string() }).nullable(),
  accountId: z.uuid().nullable(),
  category: z.object({
    excludeFromTotals: z.boolean(),
    icon: z.string(),
    iconColor: IconColorApiSchema,
    id: z.uuid(),
    name: z.string(),
    systemKey: z.enum(SystemCategoryKey).nullable(),
  }),
  categoryId: z.uuid(),
  createdAt: z.iso.datetime(),
  creditCard: z
    .object({
      color: z.string(),
      id: z.uuid(),
      lastDigits: z.string().optional(),
      title: z.string(),
    })
    .nullable(),
  creditCardId: z.uuid().nullable(),
  currency: CurrencyApiSchema,
  date: z.string(),
  description: z.string(),
  earlyPayment: z
    .object({ creditCardId: z.uuid(), id: z.uuid(), invoiceMonth: z.string() })
    .nullable(),
  externalLock: z.enum(TransactionExternalLock).optional(),
  id: z.uuid(),
  installmentCount: z.number().int().nullable(),
  installmentNumber: z.number().int().nullable(),
  installmentPlanId: z.uuid().nullable(),
  invoiceMonth: z.string().nullable(),
  // Spec 059: free text of normal rows; always null on system rows.
  notes: z.string().nullable(),
  // Only on create / update responses of card purchases: the purchase left the card over its limit.
  overLimit: z.boolean().optional(),
  // Series position / total (null without end date) / id / frequency; all null outside a recurring series.
  occurrenceCount: z.number().int().nullable(),
  occurrenceNumber: z.number().int().nullable(),
  owner: OwnerTypeApiSchema,
  ownerId: z.uuid(),
  // Stored for account rows; derived from the invoice for card rows.
  paid: z.boolean(),
  projected: z.boolean(),
  recurrenceFrequency: FrequencyApiSchema.nullable(),
  recurrenceId: z.uuid().nullable(),
  tags: z.array(TagRefApiSchema),
  type: TransactionTypeApiSchema,
  updatedAt: z.iso.datetime(),
  value: z.number().int(),
});

export type ConfirmAmountApiInput = z.infer<typeof ConfirmAmountApiSchema>;
export type ConfirmAmountsApiInput = z.infer<typeof ConfirmAmountsApiSchema>;
export type ConfirmTransactionApiInput = z.infer<typeof ConfirmTransactionApiSchema>;
export type CreateTransactionApiInput = z.infer<typeof CreateTransactionApiSchema>;
export type UpdateTransactionApiInput = z.infer<typeof UpdateTransactionApiSchema>;

export class ConfirmAmountBody extends createZodDto(ConfirmAmountApiSchema) {}
export class ConfirmAmountsBody extends createZodDto(ConfirmAmountsApiSchema) {}
export class ConfirmTransactionBody extends createZodDto(ConfirmTransactionApiSchema) {}
export class CreateTransactionBody extends createZodDto(CreateTransactionApiSchema) {}
// Spec 079: a row carries ids only; the entities it references come once in `lookups`. Null and empty
// fields are left out, and so are the timestamps and the ids that were repeated by nested objects.
export const TransactionItemApiSchema = z.strictObject({
  accountId: z.uuid().optional(),
  categoryId: z.uuid(),
  creditCardId: z.uuid().optional(),
  currency: CurrencyApiSchema,
  date: z.string(),
  description: z.string(),
  earlyPayment: TransactionApiSchema.shape.earlyPayment.unwrap().optional(),
  // Spec 145: the BRL value is an estimate until confirmed (absent when false).
  estimated: z.literal(true).optional(),
  // Spec 107: the module that manages the row; edit and delete go through it (422 `EXTERNALLY_LOCKED`).
  externalLock: z.enum(TransactionExternalLock).optional(),
  id: z.uuid(),
  installmentCount: z.number().int().optional(),
  installmentNumber: z.number().int().optional(),
  installmentPlanId: z.uuid().optional(),
  invoiceMonth: z.string().optional(),
  // Spec 163: the IOF embedded in `value` of a confirmed estimate (absent when not stored).
  iofAmount: z.number().int().optional(),
  // Spec 145: the original amount in the trip currency and the entry rate.
  local: z
    .strictObject({
      fxRate: z.string(),
      originalAmount: z.number().int(),
      originalCurrency: CurrencyApiSchema,
    })
    .optional(),
  notes: z.string().optional(),
  occurrenceCount: z.number().int().optional(),
  occurrenceNumber: z.number().int().optional(),
  overLimit: z.boolean().optional(),
  owner: OwnerTypeApiSchema,
  ownerId: z.uuid(),
  paid: z.boolean(),
  projected: z.boolean().optional(),
  recurrenceFrequency: FrequencyApiSchema.optional(),
  recurrenceId: z.uuid().optional(),
  tagIds: z.array(z.uuid()).optional(),
  // Spec 167 FR 25: the financing this row pays (`lookups.financings[financingId]`).
  financingId: z.uuid().optional(),
  // Spec 187: the routine and task the row is linked to (`lookups.routines`, `lookups.routineTasks`).
  routineId: z.uuid().optional(),
  // Spec 188: only when true, the row belongs to a series a routine task drives.
  routineManaged: z.boolean().optional(),
  routineTaskId: z.uuid().optional(),
  // Spec 144: the trip of the row (`lookups.trips[tripId]`).
  tripId: z.uuid().optional(),
  // Spec 119: a part of a split (`lookups.splits[splitId]`); true when the row stores the header description.
  descriptionInherited: z.literal(true).optional(),
  splitId: z.uuid().optional(),
  splitPosition: z.number().int().optional(),
  // Spec 120 FR 40: the posting of a stock purchase (single-category case).
  stockPurchaseId: z.uuid().optional(),
  // Spec 098: out, in and fee rows of a transfer (`lookups.transfers[transferId]`).
  transferId: z.uuid().optional(),
  type: TransactionTypeApiSchema,
  value: z.number().int(),
});

// Spec 163 FR 11: what the bulk confirm answers (the 079 lookups of the changed rows come with the next read).
export const ConfirmAmountsOutputSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      amountEstimated: z.literal(false),
      id: z.uuid(),
      iofAmount: z.number().int().nullable(),
      value: z.number().int(),
    }),
  ),
  lookups: z.strictObject({}),
});
export class ConfirmAmountsOutput extends createZodDto(ConfirmAmountsOutputSchema) {}

export const TransactionLookupsApiSchema = z.strictObject({
  accounts: z.record(z.uuid(), z.strictObject({ icon: z.string(), name: z.string() })),
  categories: z.record(
    z.uuid(),
    z.strictObject({
      excludeFromTotals: z.literal(true).optional(),
      icon: z.string(),
      iconColor: IconColorApiSchema,
      name: z.string(),
      systemKey: z.enum(SystemCategoryKey).optional(),
    }),
  ),
  creditCards: z.record(
    z.uuid(),
    z.strictObject({
      color: z.string(),
      lastDigits: z.string().optional(),
      title: z.string(),
    }),
  ),
  // Spec 119 FR 27-28: present only when a row is a part of a split; `matched*` follow the request filters.
  splits: z
    .record(
      z.uuid(),
      z.strictObject({
        description: z.string(),
        matchedCount: z.number().int(),
        matchedTotal: z.number().int(),
        notes: z.string().optional(),
        occurrenceNumber: z.number().int().optional(),
        paid: z.boolean().optional(),
        partCount: z.number().int(),
        recurrenceId: z.uuid().optional(),
        // Spec 120 FR 40: the purchase that owns the split (read-only in finance).
        stockPurchaseId: z.uuid().optional(),
        total: z.number().int(),
        type: TransactionTypeApiSchema,
      }),
    )
    .optional(),
  tags: z.record(z.uuid(), z.strictObject({ name: z.string() })),
  // Spec 167: present only when a row pays a financing the caller reads.
  financings: z
    .record(
      z.uuid(),
      z.strictObject({
        color: z.string().optional(),
        icon: z.string().optional(),
        name: z.string(),
      }),
    )
    .optional(),
  // Spec 187: present only when a row is linked to a routine the caller reads (and the task of such a row).
  routines: z
    .record(
      z.uuid(),
      z.strictObject({ color: z.string(), icon: z.string(), id: z.string(), name: z.string() }),
    )
    .optional(),
  routineTasks: z.record(z.uuid(), z.strictObject({ id: z.string(), name: z.string() })).optional(),
  // Spec 144: present only when a row belongs to a trip the caller reads.
  trips: z
    .record(z.uuid(), z.strictObject({ color: z.string(), icon: z.string(), name: z.string() }))
    .optional(),
  // Spec 098: present only when a row belongs to a transfer. A side the caller cannot read is left out and
  // `counterpartHidden` is true (the row is read-only, "Conta de outro dono").
  transfers: z
    .record(
      z.uuid(),
      z.strictObject({
        amountIn: z.number().int().nullable().optional(),
        amountOut: z.number().int().nullable().optional(),
        counterpartHidden: z.literal(true).optional(),
        currencyIn: CurrencyApiSchema,
        currencyOut: CurrencyApiSchema,
        dateIn: z.string(),
        dateOut: z.string(),
        feeTransactionId: z.uuid().optional(),
        fromAccountId: z.uuid().optional(),
        recurrenceId: z.uuid().optional(),
        toAccountId: z.uuid().optional(),
      }),
    )
    .optional(),
});

// Spec 078: one keyset page of the list; `nextCursor` is null on the last page.
export const TransactionPageApiSchema = z.object({
  items: z.array(TransactionItemApiSchema),
  lookups: TransactionLookupsApiSchema,
  nextCursor: z.string().nullable(),
});

export const TransactionWithLookupsApiSchema = z.object({
  // Spec 102: present on rows of the two investment categories.
  // Spec 107: `incomeId` instead of `operationId` on a row locked by an investment income.
  investment: z
    .union([
      z.object({ assetId: z.uuid(), operationId: z.uuid() }),
      z.object({ assetId: z.uuid(), incomeId: z.uuid() }),
    ])
    .optional(),
  item: TransactionItemApiSchema,
  lookups: TransactionLookupsApiSchema,
  // Spec 160: present on a row a trip settlement manages (edit it in the trip).
  tripSettlement: z.object({ settlementId: z.uuid(), tripId: z.uuid() }).optional(),
});

export type TransactionItem = z.infer<typeof TransactionItemApiSchema>;
export type TransactionLookups = z.infer<typeof TransactionLookupsApiSchema>;

export class TransactionOutput extends createZodDto(TransactionApiSchema) {}
export class TransactionPageOutput extends createZodDto(TransactionPageApiSchema) {}
export class TransactionWithLookupsOutput extends createZodDto(TransactionWithLookupsApiSchema) {}
export class UpdateTransactionBody extends createZodDto(UpdateTransactionApiSchema) {}
