import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  CurrencySchema,
  DescriptionSchema,
  InvoiceMonthSchema,
  LocalAmountSchema,
  NotesSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  TagNamesSchema,
  TransactionTypeSchema,
  TripRefSchema,
  ValueSchema,
} from '@finance/application/dto/FinanceCommon';

export const CreateTransactionSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    accountId: z.string().min(1).optional(),
    categoryId: z.string().min(1),
    creditCardId: z.string().min(1).optional(),
    currency: CurrencySchema.optional(),
    date: CalendarDateSchema,
    description: DescriptionSchema,
    // Spec 095: card purchases only; previous, computed or next invoice of the date. Omitted → computed.
    invoiceMonth: InvoiceMonthSchema.optional(),
    // Spec 167 FR 20: the financing a paid extra-amortization row belongs to (no `financing_month`).
    financingId: z.string().min(1).optional(),
    // Spec 165: the "To record" item this create records, and the user who recorded it.
    inboxItemId: z.string().min(1).optional(),
    // Spec 145: amount typed in the trip currency on a BRL source; the row is stored estimated.
    local: LocalAmountSchema.optional(),
    notes: NotesSchema.optional(),
    owner: OwnerTypeSchema,
    ownerId: OwnerIdSchema,
    // Account rows only; omitted → paid when dated up to `today` (spec 033 FR 4).
    paid: z.boolean().optional(),
    // Spec 096: a card expense not charged yet; refused on anything else by the use case.
    projected: z.boolean().optional(),
    // Spec 165 FR 6: the user who records the inbox item (`recorded_by`); sent by the API with `inboxItemId`.
    recordedBy: z.string().min(1).optional(),
    // Spec 043: tag names (max 10, 30 characters each).
    tags: TagNamesSchema.optional(),
    // Spec 144: link the new row to a trip (the API checked it through the travel use cases).
    trip: TripRefSchema.optional(),
    // Local calendar day of the caller: only used to read the card's invoices after a purchase.
    today: CalendarDateSchema,
    type: TransactionTypeSchema,
    value: ValueSchema,
  })
  .refine((input) => (input.accountId === undefined) !== (input.creditCardId === undefined), {
    message: 'Send either accountId or creditCardId',
  });

export type CreateTransactionInput = z.input<typeof CreateTransactionSchema>;
