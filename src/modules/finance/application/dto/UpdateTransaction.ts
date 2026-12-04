import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  DescriptionSchema,
  InvoiceMonthSchema,
  NotesSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  TagNamesSchema,
  TransactionTypeSchema,
  ValueSchema,
} from '@finance/application/dto/FinanceCommon';
import { InstallmentEditScope } from '@finance/domain/enum';

export const UpdateTransactionSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    accountId: z.string().min(1).optional(),
    categoryId: z.string().min(1).optional(),
    creditCardId: z.string().min(1).optional(),
    date: CalendarDateSchema.optional(),
    description: DescriptionSchema.optional(),
    fromStockPurchase: z.boolean().optional(),
    id: z.string().min(1),
    // Spec 095: the invoice of a card purchase (or of an installment row, with `scope`).
    invoiceMonth: InvoiceMonthSchema.optional(),
    // Spec 145 rule 19: new original amount and/or rate of an estimated row; `value` is recomputed.
    local: z
      .object({
        fxRate: z.string().optional(),
        originalAmount: z.number().int().positive().optional(),
      })
      .optional(),
    notes: NotesSchema.optional(),
    owner: OwnerTypeSchema.optional(),
    ownerId: OwnerIdSchema.optional(),
    paid: z.boolean().optional(),
    // Required for installments: which rows the edit reaches (spec 030 FR 11).
    scope: z.enum(InstallmentEditScope).optional(),
    // `[]` removes every tag; omitted leaves them (spec 043 FR 9).
    tags: TagNamesSchema.optional(),
    today: CalendarDateSchema,
    type: TransactionTypeSchema.optional(),
    value: ValueSchema.optional(),
  })
  .refine((input) => input.accountId === undefined || input.creditCardId === undefined, {
    message: 'Send either accountId or creditCardId',
  })
  .refine(
    (input) =>
      input.accountId !== undefined ||
      input.categoryId !== undefined ||
      input.creditCardId !== undefined ||
      input.date !== undefined ||
      input.description !== undefined ||
      input.invoiceMonth !== undefined ||
      input.local !== undefined ||
      input.notes !== undefined ||
      input.owner !== undefined ||
      input.ownerId !== undefined ||
      input.paid !== undefined ||
      input.tags !== undefined ||
      input.type !== undefined ||
      input.value !== undefined,
    { message: 'At least one field is required' },
  );

export type UpdateTransactionInput = z.input<typeof UpdateTransactionSchema>;
