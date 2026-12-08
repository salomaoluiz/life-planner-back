import { z } from 'zod';

import AccountEntity from '@finance/domain/entity/AccountEntity';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import { isPeriodValid } from '@finance/domain/entity/TransactionFilter';
import { RecurrenceUnit, TransactionType } from '@finance/domain/enum';
import { SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';
import { FX_RATE_SOURCES } from '@finance/domain/service/LocalAmount';
import { normalizeNotes, NOTES_MAX } from '@finance/domain/service/Notes';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const INT4_MAX = 2147483647;
export const INT4_MIN = -2147483648;

// `YYYY-MM-DD` that is also a real calendar day (rejects 2026-02-30, 2026-13-01, 2026-10-3 and timestamps).
function isValidCalendarDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
// Category scope `ALL` (spec 038): the creator's Personal scope plus every family they are in.
export const ALL_SCOPES = 'ALL';
export const BalanceSchema = z.number().int().min(INT4_MIN).max(INT4_MAX);
export const CurrencySchema = z.enum(SUPPORTED_CURRENCIES);
// Spec 114: "every `interval` `unit`s"; the range of `interval` per unit is checked by the use cases (422).
export const FrequencySchema = z.strictObject({
  interval: z.number().int().min(1),
  unit: z.enum(RecurrenceUnit),
});
export const IconSchema = z.string().trim().min(1).max(50);
export const NameSchema = z.string().trim().min(1).max(60);
export const OwnerIdSchema = z.string().min(1);
export const OwnerTypeSchema = z.enum(OwnerType);
// Spec 144: the trip a create links to (the API authorized it; the owner is what the section 4 rules need).
export const TripRefSchema = z.object({
  // Spec 151: the booking of the trip (authorized by the API through the travel use cases).
  bookingId: z.string().min(1).optional(),
  // Spec 145: the trip's destination currency (null on a national trip).
  currency: z.string().nullable().optional(),
  id: z.string().min(1),
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
});
// Spec 145 rule 13: the local-currency entry of a trip expense (all four fields together).
export const LocalAmountSchema = z.object({
  fxRate: z.string(),
  fxRateSource: z.enum(FX_RATE_SOURCES),
  originalAmount: z.number().int().positive(),
  originalCurrency: CurrencySchema,
});
export const IconColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
// Spec 043 FR 1/4: 1-30 characters after trimming, at most 10 per record.
export const TagNameSchema = z.string().trim().min(1).max(30);
export const TagNamesSchema = z.array(TagNameSchema).max(10);
export const TransactionTypeSchema = z.enum(TransactionType);
export const CalendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isValidCalendarDate, { message: 'Invalid calendar date' });
export const DescriptionSchema = z.string().trim().min(1).max(200);
// Spec 059: optional free text; `null` or empty clears it, absent leaves it (on update). Trimmed length <= 1000.
export const NotesSchema = z
  .string()
  .trim()
  .max(NOTES_MAX)
  .nullable()
  .transform((value) => normalizeNotes(value));
// Integer cents, strictly positive (the sign comes from the type), max int4.
export const ValueSchema = z.number().int().min(1).max(INT4_MAX);

// `YYYY-MM`
export const InvoiceMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

// Spec 045: the filters shared by the transactions, invoices and projections lists.
export const TransactionFilterSchema = z
  .object({
    accountIds: z.array(z.string().min(1)).optional(),
    categoryIds: z.array(z.string().min(1)).optional(),
    creditCardIds: z.array(z.string().min(1)).optional(),
    currency: z.enum(SUPPORTED_CURRENCIES).optional(),
    from: CalendarDateSchema.optional(),
    kind: z.enum(['TRANSFER']).optional(),
    paid: z.boolean().optional(),
    projected: z.boolean().optional(),
    q: z.string().trim().min(1).max(100).optional(),
    tagIds: z.array(z.string().min(1)).optional(),
    to: CalendarDateSchema.optional(),
    tripId: z.string().min(1).optional(),
  })
  .refine((value) => (value.from === undefined) === (value.to === undefined), {
    message: 'from and to go together',
  })
  .refine((value) => !value.from || !value.to || isPeriodValid(value.from, value.to), {
    message: 'The period can be at most 2 years',
  });

// Spec 083: data the caller already read in this request, so a use case does not read it again.
export const PreloadedSchema = z
  .object({
    accounts: z.array(z.custom<AccountEntity>()).optional(),
    cards: z.array(z.custom<CreditCardEntity>()).optional(),
    categories: z.array(z.custom<CategoryEntity>()).optional(),
  })
  .optional();
