import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// Spec 162 section 7: money in minor units of the stated currency (BRL cents for `paid`, `heldBrl`, `brl`), rates as
// decimal strings with 6 places. Optional fields are omitted, never null, except the ones the spec shows as null.
const RateSchema = z
  .string()
  .regex(/^\d{1,8}(\.\d{1,6})?$/)
  .refine((value) => Number(value) > 0);
const AmountSchema = z.number().int().positive().max(2_000_000_000);
const DaySchema = z.iso.date();

const WalletApiSchema = z.strictObject({
  accountId: z.uuid(),
  archived: z.boolean(),
  average: z.string().nullable(),
  balance: z.number().int(),
  name: z.string(),
  openingBalance: z.number().int(),
  openingRate: z.string().nullable(),
  openingRateManual: z.boolean(),
  owner: z.enum(['FAMILY', 'USER']),
  ownerName: z.string().nullable(),
  purchaseCount: z.number().int(),
  type: z.string(),
});
const PurchaseApiSchema = z.strictObject({
  date: z.string(),
  fee: z.number().int(),
  fromAccountName: z.string().nullable(),
  paid: z.number().int(),
  rate: z.string().nullable(),
  received: z.number().int().nullable(),
  toAccountId: z.uuid(),
  transferId: z.uuid(),
  waitingAmount: z.boolean(),
});
const PlanApiSchema = z.strictObject({
  alertRate: z.string().nullable(),
  bought: z.number().int(),
  finished: z.boolean(),
  left: z.number().int(),
  monthsLeft: z.number().int(),
  perMonth: z.number().int(),
  target: z.number().int(),
});
export const CurrencyViewApiSchema = z.strictObject({
  average: z.string().nullable(),
  // The 098 transfer (purchase, exchange back) this write created; the activity recorder reads it.
  createdId: z.uuid().optional(),
  currency: z.string(),
  diffBp: z.number().int().nullable(),
  exchangeResult: z.strictObject({ brl: z.number().int(), exchanges: z.number().int() }).nullable(),
  held: z.number().int(),
  heldBrl: z.number().int(),
  leftover: z.strictObject({ amount: z.number().int(), brl: z.number().int() }).nullable(),
  plan: PlanApiSchema.nullable(),
  purchases: z.array(PurchaseApiSchema),
  readOnly: z.boolean(),
  todayRate: z.string().nullable(),
  todayRateDate: z.string().nullable(),
  unmarkedTripTransfers: z.number().int(),
  wallets: z.array(WalletApiSchema),
});
export type CurrencyViewApiType = z.infer<typeof CurrencyViewApiSchema>;

export class CurrencyViewOutput extends createZodDto(CurrencyViewApiSchema) {}

export const CountOutputApiSchema = z.strictObject({
  difference: z.number().int().nonnegative(),
  transactionId: z.uuid().optional(),
  view: CurrencyViewApiSchema.optional(),
});
export type CountOutputApiType = z.infer<typeof CountOutputApiSchema>;

export class CountOutput extends createZodDto(CountOutputApiSchema) {}

export const CandidatesApiSchema = z.strictObject({
  accounts: z.array(
    z.strictObject({
      balance: z.number().int(),
      id: z.uuid(),
      name: z.string(),
      owner: z.enum(['FAMILY', 'USER']),
      receivedTripPurchase: z.boolean(),
      type: z.string(),
    }),
  ),
});
export type CandidatesApiType = z.infer<typeof CandidatesApiSchema>;

export class TripCurrencyCandidatesOutput extends createZodDto(CandidatesApiSchema) {}

export const CurrencyQuerySchema = z.object({ today: DaySchema.optional() });
export const PurchaseBodySchema = z.strictObject({
  date: DaySchema,
  description: z.string().trim().min(1).max(120).optional(),
  fee: AmountSchema.nullish(),
  fromAccountId: z.uuid(),
  notes: z.string().trim().max(1000).nullish(),
  paid: AmountSchema,
  received: AmountSchema,
  walletAccountId: z.uuid(),
});
export const ExchangeBackBodySchema = z.strictObject({
  amountOut: AmountSchema,
  date: DaySchema,
  description: z.string().trim().min(1).max(120).optional(),
  fee: AmountSchema.nullish(),
  received: AmountSchema,
  toAccountId: z.uuid(),
  walletAccountId: z.uuid(),
});
export const PlanBodySchema = z.strictObject({
  alertRate: RateSchema.nullable(),
  target: AmountSchema,
});
export const CreateWalletBodySchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  owner: z.enum(['FAMILY', 'USER']),
});
export const MarkWalletBodySchema = z.strictObject({
  openingRate: RateSchema.nullable().optional(),
});
export const CountBodySchema = z.strictObject({
  categoryId: z.uuid(),
  counted: z.number().int().min(0).max(2_000_000_000),
  date: DaySchema.nullish(),
  description: z.string().trim().min(1).max(120).optional(),
});
