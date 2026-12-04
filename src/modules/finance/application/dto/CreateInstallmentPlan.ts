import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  CurrencySchema,
  DescriptionSchema,
  InvoiceMonthSchema,
  NotesSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  TagNamesSchema,
  TripRefSchema,
  ValueSchema,
} from '@finance/application/dto/FinanceCommon';
import { MAX_INSTALLMENTS, MIN_INSTALLMENTS } from '@finance/domain/service/InstallmentPlan';

export const InstallmentsSchema = z.number().int().min(MIN_INSTALLMENTS).max(MAX_INSTALLMENTS);

export const CreateInstallmentPlanSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    categoryId: z.string().min(1),
    creditCardId: z.string().min(1),
    currency: CurrencySchema.optional(),
    date: CalendarDateSchema,
    // Spec 095: the invoice of the 1st installment (previous, computed or next of the date).
    description: DescriptionSchema,
    firstInvoiceMonth: InvoiceMonthSchema.optional(),
    installments: InstallmentsSchema,
    notes: NotesSchema.optional(),
    // Spec 144: link the new group to a trip (checked by the API through the travel use cases).
    owner: OwnerTypeSchema,
    ownerId: OwnerIdSchema,
    trip: TripRefSchema.optional(),
    // Spec 043 FR 10: attached to every installment row.
    tags: TagNamesSchema.optional(),
    // Local calendar day of the caller: only used to read the card's invoices after the purchase.
    today: CalendarDateSchema,
    // The TOTAL in cents.
    value: ValueSchema,
  })
  .refine((input) => input.value >= input.installments, {
    message: 'The total needs at least one cent per installment',
    path: ['value'],
  });

export type CreateInstallmentPlanInput = z.input<typeof CreateInstallmentPlanSchema>;
