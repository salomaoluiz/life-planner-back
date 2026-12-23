import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  InvestmentAssetClass,
  InvestmentAssetStatus,
  InvestmentFeeKind,
  InvestmentFixedIncomeLiquidity,
  InvestmentFixedIncomeProduct,
  InvestmentFixedIncomeRateMode,
  InvestmentFixedIncomeRedemptionKind,
  InvestmentOperationType,
  InvestmentSectorSource,
  InvestmentValuationSource,
} from '@investment/domain/enum';
import { SUPPORTED_CURRENCIES } from '@investment/domain/enum/Currency';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Quantities and unit prices travel as decimal strings (up to 8 places), never as numbers.
const DecimalApiSchema = z.string().regex(/^\d+(\.\d{1,8})?$/);
const CalendarDateApiSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// BRL per 1 unit of the foreign currency, a decimal string (spec 104).
const FxRateApiSchema = z.string().regex(/^\d+(\.\d{1,6})?$/);
const CurrencyApiSchema = z.enum(SUPPORTED_CURRENCIES);
// Spec 139 FR 6: integer 0..100.
export const ScoreApiSchema = z.number().int().min(0).max(100);
const OwnerTypeApiSchema = z.enum(OwnerType);

const FeeApiSchema = z.strictObject({
  amount: z.number().int().positive(),
  description: z.string().trim().min(1).max(60).nullish(),
  kind: z.enum(InvestmentFeeKind),
});

export const CreateAssetApiSchema = z.strictObject({
  assetClass: z.enum(InvestmentAssetClass),
  currency: CurrencyApiSchema.optional(),
  currentUnitPrice: DecimalApiSchema.nullish(),
  name: z.string(),
  owner: OwnerTypeApiSchema,
  ownerId: z.uuid(),
  score: ScoreApiSchema.nullish(),
  ticker: z.string().nullish(),
});

export const UpdateAssetApiSchema = z
  .strictObject({
    assetClass: z.enum(InvestmentAssetClass),
    currency: CurrencyApiSchema,
    name: z.string(),
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
    score: ScoreApiSchema.nullable(),
    // Spec 170 FR 25: a string sets it MANUAL (null clears it); `sectorAuto: true` goes back to the automatic one.
    sector: z.string().nullable(),
    sectorAuto: z.literal(true),
    status: z.enum(InvestmentAssetStatus),
    ticker: z.string().nullable(),
  })
  .partial();

const CreateTradeApiSchema = z.strictObject({
  accountId: z.uuid().nullish(),
  date: CalendarDateApiSchema,
  fees: z.array(FeeApiSchema).max(10).optional(),
  fxRate: FxRateApiSchema.nullish(),
  generateTransaction: z.boolean().optional(),
  // Spec 168 FR 17: the GOAL item this BUY is recorded from; the item is recalculated in the same request.
  inboxItemId: z.uuid().optional(),
  quantity: DecimalApiSchema,
  type: z.enum([InvestmentOperationType.BUY, InvestmentOperationType.SELL]),
  unitPrice: DecimalApiSchema,
});
// Spec 108 FR 6: an event carries none of the buy and sell fields (the strict object answers 400 for them) and
// never a finance entry. Which of the ratio or bonus fields it needs is checked by the use case.
const CreateEventApiSchema = z.strictObject({
  bonusPercent: DecimalApiSchema.optional(),
  bonusUnitCost: DecimalApiSchema.nullish(),
  date: CalendarDateApiSchema,
  generateTransaction: z.literal(false).optional(),
  // Spec 168 FR 17: only a BUY can be recorded from a goal item (422 INBOX_ITEM_KIND_MISMATCH).
  inboxItemId: z.uuid().optional(),
  ratioFrom: DecimalApiSchema.optional(),
  ratioTo: DecimalApiSchema.optional(),
  type: z.enum([
    InvestmentOperationType.SPLIT,
    InvestmentOperationType.REVERSE_SPLIT,
    InvestmentOperationType.BONUS,
  ]),
});
export const CreateOperationApiSchema = z.discriminatedUnion('type', [
  CreateTradeApiSchema,
  CreateEventApiSchema,
]);

// The asset and the type cannot change (FR 18): `.strict()` rejects them.
// Spec 105: on a calculated title the body is `{ date, amount, ... }` (contribution) or `{ date, kind, netAmount, ... }`.
export const UpdateOperationApiSchema = z
  .strictObject({
    accountId: z.uuid().nullable(),
    amount: z.number().int().positive(),
    // Spec 108: the fields of an event, and the auction amount of a fraction sale (0 only without a finance entry).
    bonusPercent: DecimalApiSchema,
    bonusUnitCost: DecimalApiSchema.nullable(),
    date: CalendarDateApiSchema,
    fees: z.array(FeeApiSchema).max(10),
    fxRate: FxRateApiSchema.nullable(),
    generateTransaction: z.boolean(),
    grossAmount: z.number().int().min(0),
    kind: z.enum(InvestmentFixedIncomeRedemptionKind),
    netAmount: z.number().int().positive(),
    quantity: DecimalApiSchema,
    ratioFrom: DecimalApiSchema,
    ratioTo: DecimalApiSchema,
    unitPrice: DecimalApiSchema,
  })
  .partial();

export const UpsertValuationApiSchema = z.strictObject({ unitPrice: DecimalApiSchema });

export const ValuationDateParamSchema = CalendarDateApiSchema;

export const PositionApiSchema = z.strictObject({
  averagePrice: z.string().nullable(),
  cost: z.number().int(),
  currentUnitPrice: z.string().nullable(),
  currentValue: z.number().int().nullable(),
  currentValueDate: z.string().nullable(),
  openResult: z.number().int().nullable(),
  openResultPercent: z.number().nullable(),
  // Spec 108 FR 12: fractions that left the position and wait for their sale.
  pendingFractions: z.array(
    z.strictObject({
      cost: z.number().int(),
      date: z.string(),
      eventId: z.uuid(),
      quantity: z.string(),
    }),
  ),
  quantity: z.string(),
  realizedResult: z.number().int(),
});

export const QuoteApiSchema = z.strictObject({
  changePercent: z.string().nullable(),
  dayHigh: z.string().nullable(),
  dayLow: z.string().nullable(),
  fetchedAt: z.iso.datetime(),
  market: z.enum(QuoteMarket),
  previousClose: z.string().nullable(),
  price: z.string(),
  quotedAt: z.iso.datetime(),
  source: z.string(),
  stale: z.boolean(),
  ticker: z.string(),
  unavailable: z.boolean(),
});
const FxApiSchema = z.strictObject({ quotedAt: z.iso.datetime(), rate: z.string() });

const TotalsApiSchema = z.strictObject({
  gross: z.number().int(),
  iof: z.number().int(),
  ir: z.number().int(),
  net: z.number().int(),
});
const FixedIncomeLotApiSchema = z.strictObject({
  date: z.string(),
  days: z.number().int(),
  gross: z.number().int(),
  iof: z.number().int(),
  iofRate: z.string(),
  ir: z.number().int(),
  irRate: z.string(),
  net: z.number().int(),
  operationId: z.uuid(),
  principal: z.number().int(),
  remainingPrincipal: z.number().int(),
});
export const FixedIncomeRateApiSchema = z.strictObject({
  annualRate: z.string().nullable(),
  cdiPercent: z.string().nullable(),
  effectiveRate: z.string(),
  id: z.uuid(),
  mode: z.enum(InvestmentFixedIncomeRateMode),
  spread: z.string().nullable(),
  startDate: z.string(),
});
export const FixedIncomeAdjustmentApiSchema = z.strictObject({
  date: z.string(),
  grossAmount: z.number().int(),
  id: z.uuid(),
});
// Spec 105 FR 26: the list carries the summary, the detail adds the history, the lots and the projection.
const FixedIncomeListApiSchema = z.strictObject({
  currentEffectiveRate: z.string().nullable(),
  // Spec 113 FR 14: no stored index yet, so the totals are `null` and the screen waits for the Central Bank.
  indexMissing: z.boolean(),
  liquidity: z.enum(InvestmentFixedIncomeLiquidity),
  liquidityDate: z.string().nullable(),
  maturityDate: z.string(),
  maturityPending: z.boolean(),
  // Spec 113 FR 16: a redemption the recalculated curve no longer covers.
  needsReview: z.strictObject({ date: z.string(), operationId: z.uuid() }).nullable(),
  product: z.enum(InvestmentFixedIncomeProduct),
  taxExempt: z.boolean(),
  today: TotalsApiSchema.nullable(),
});
const FixedIncomeDetailApiSchema = FixedIncomeListApiSchema.extend({
  adjustments: z.array(FixedIncomeAdjustmentApiSchema),
  atMaturity: TotalsApiSchema.nullable(),
  lots: z.array(FixedIncomeLotApiSchema),
  rates: z.array(FixedIncomeRateApiSchema),
});

const ConversionLinkApiSchema = z.strictObject({
  assetId: z.uuid(),
  conversionId: z.uuid(),
  date: z.string(),
  ticker: z.string().optional(),
});

export const AssetItemApiSchema = z.strictObject({
  archivedAt: z.iso.datetime().nullable(),
  assetClass: z.enum(InvestmentAssetClass),
  averageFxRate: z.string().nullable(),
  // Spec 112 FR 17: where a destination's quotas came from / where an origin was converted to.
  convertedFrom: z.array(ConversionLinkApiSchema).optional(),
  convertedTo: ConversionLinkApiSchema.optional(),
  costBrl: z.number().int().nullable(),
  currency: z.string(),
  currentPriceSource: z.enum(['MANUAL', 'QUOTE']).nullable(),
  fixedIncome: FixedIncomeListApiSchema.nullable(),
  fx: FxApiSchema.nullable(),
  id: z.uuid(),
  marketValueBrl: z.number().int().nullable(),
  name: z.string(),
  operationCount: z.number().int(),
  operationsWithoutFxRate: z.number().int(),
  owner: OwnerTypeApiSchema,
  // Spec 108 FR 32: event suggestions waiting for a decision (the list only) and fractions still to sell.
  ownerId: z.uuid(),
  pendingEventSuggestions: z.number().int().optional(),
  pendingFractionCount: z.number().int(),
  position: PositionApiSchema,
  quote: QuoteApiSchema.nullable(),
  resultBrl: z.number().int().nullable(),
  resultBrlFromAsset: z.number().int().nullable(),
  resultBrlFromFx: z.number().int().nullable(),
  resultBrlPercent: z.number().nullable(),
  score: ScoreApiSchema.nullable(),
  // Spec 170: sector of the asset (pt-BR label) and where it came from.
  sector: z.string().nullable(),
  sectorSource: z.enum(InvestmentSectorSource).nullable(),
  status: z.enum(InvestmentAssetStatus),
  ticker: z.string().nullable(),
});

const OperationFeeApiSchema = z.strictObject({
  amount: z.number().int(),
  description: z.string().nullable(),
  id: z.uuid(),
  kind: z.enum(InvestmentFeeKind),
});

// Spec 108: an event (SPLIT, REVERSE_SPLIT, BONUS) carries its ratio or bonus fields and the before/after numbers
// instead of the buy and sell fields, which are left out.
export const OperationApiSchema = z.strictObject({
  accountId: z.uuid().nullable().optional(),
  averagePriceAfter: z.string().nullable().optional(),
  averagePriceBefore: z.string().nullable().optional(),
  bonusPercent: z.string().optional(),
  bonusUnitCost: z.string().optional(),
  // Spec 112 FR 22: the stored snapshot (`costOut` / `costIn`), the cash share of the cost and the counterpart.
  cashCost: z.number().int().optional(),
  conversion: z
    .strictObject({
      assetId: z.uuid(),
      cashAmount: z.number().int().optional(),
      cashReferenceUnitValue: z.string().optional(),
      conversionId: z.uuid(),
      locked: z.boolean(),
      ratioFrom: z.string(),
      ratioTo: z.string(),
      ticker: z.string().optional(),
    })
    .optional(),
  conversionCost: z.number().int().optional(),
  costRemoved: z.number().int().nullable(),
  date: z.string(),
  fees: z.array(OperationFeeApiSchema),
  feesTotal: z.number().int().optional(),
  fractionCost: z.number().int().optional(),
  fractionOfOperationId: z.uuid().optional(),
  fractionQuantity: z.string().optional(),
  fxRate: z.string().nullable().optional(),
  generateTransaction: z.boolean().optional(),
  gross: z.number().int().optional(),
  id: z.uuid(),
  netAmount: z.number().int().nullable().optional(),
  quantity: z.string().optional(),
  quantityAfter: z.string().optional(),
  quantityBefore: z.string().optional(),
  ratioFrom: z.string().optional(),
  ratioTo: z.string().optional(),
  realizedResult: z.number().int().nullable(),
  redemptionKind: z.enum(InvestmentFixedIncomeRedemptionKind).nullable().optional(),
  total: z.number().int().optional(),
  transactionId: z.uuid().nullable().optional(),
  type: z.enum(InvestmentOperationType),
  unitPrice: z.string().optional(),
});

export const ValuationApiSchema = z.strictObject({
  date: z.string(),
  id: z.uuid(),
  source: z.enum(InvestmentValuationSource),
  unitPrice: z.string(),
});

export const AssetListApiSchema = z.strictObject({ items: z.array(AssetItemApiSchema) });
export const AssetDetailApiSchema = z.strictObject({
  item: AssetItemApiSchema.extend({
    fixedIncome: FixedIncomeDetailApiSchema.nullable(),
    operations: z.array(OperationApiSchema),
    valuations: z.array(ValuationApiSchema),
  }),
});
export const OperationWriteApiSchema = z.strictObject({
  item: OperationApiSchema,
  position: PositionApiSchema,
});
export const ValuationWriteApiSchema = z.strictObject({
  item: ValuationApiSchema,
  position: PositionApiSchema,
});

export const ListAssetsQuerySchema = z.object({
  ownerId: z.uuid().optional(),
  status: z.enum(InvestmentAssetStatus).optional(),
});

// Spec 109: `?ownerId=a&ownerId=b` arrives as an array, `?ownerId=a` as a string; `today` is the client's local date.
export const InvestmentsSummaryQuerySchema = z.object({
  ownerId: z.union([z.uuid(), z.array(z.uuid()).min(1)]),
  today: z.iso.date().optional(),
});
// Spec 110: the overview of the portfolio for a period (up to 10 years, validated again by the use case).
export const InvestmentsDashboardQuerySchema = z.object({
  from: z.iso.date(),
  ownerId: z.union([z.uuid(), z.array(z.uuid()).min(1)]),
  to: z.iso.date(),
  today: z.iso.date().optional(),
});
export const InvestmentsDashboardApiSchema = z.strictObject({
  allocation: z.array(
    z.strictObject({
      assetClass: z.enum(InvestmentAssetClass),
      share: z.number(),
      usd: z
        .strictObject({
          fxRate: z.string(),
          resultFromAsset: z.number().int(),
          resultFromFx: z.number().int(),
          value: z.string(),
        })
        .optional(),
      value: z.number().int(),
    }),
  ),
  incomes: z.array(
    z.strictObject({
      byType: z.strictObject({
        DIVIDEND: z.number().int(),
        INTEREST: z.number().int(),
        JCP: z.number().int(),
        OTHER: z.number().int(),
        YIELD: z.number().int(),
      }),
      date: CalendarDateApiSchema,
      planned: z.number().int(),
      received: z.number().int(),
    }),
  ),
  period: z.strictObject({
    bucket: z.enum(['DAY', 'MONTH', 'WEEK']),
    from: CalendarDateApiSchema,
    to: CalendarDateApiSchema,
  }),
  ranking: z.array(
    z.strictObject({
      assetClass: z.enum(InvestmentAssetClass),
      assetId: z.string(),
      currency: z.string(),
      name: z.string(),
      openResult: z.number().int(),
      openResultPercent: z.number().nullable(),
      share: z.number(),
      ticker: z.string().nullable(),
      usdValue: z.string().optional(),
      value: z.number().int(),
      valueKind: z.enum(['COST', 'FIXED_INCOME_NET', 'MANUAL', 'QUOTE']),
    }),
  ),
  series: z.array(
    z.strictObject({
      date: CalendarDateApiSchema,
      invested: z.number().int().nullable(),
      marketValue: z.number().int().nullable(),
    }),
  ),
  summary: z.strictObject({
    assetsWithoutValue: z.number().int(),
    currentValue: z.number().int(),
    historyStartsAt: CalendarDateApiSchema.nullable(),
    incomePlanned: z.number().int(),
    incomeReceived: z.number().int(),
    invested: z.number().int(),
    openResult: z.number().int(),
    openResultPercent: z.number().nullable(),
    operationsWithoutFxRate: z.number().int(),
    realizedResult: z.number().int(),
    salesCount: z.number().int(),
    staleQuotes: z.number().int(),
  }),
});
export const InvestmentsSummaryApiSchema = z.strictObject({
  currency: z.literal('BRL'),
  currentValueCents: z.number().int(),
  hasPositions: z.boolean(),
  income: z.strictObject({
    count: z.number().int(),
    month: z.string(),
    overdueCount: z.number().int(),
    pendingSuggestions: z.number().int(),
    plannedCents: z.number().int(),
    plannedCount: z.number().int(),
    totalCents: z.number().int(),
  }),
  investedCents: z.number().int(),
  nextMaturity: z
    .strictObject({
      assetId: z.string(),
      currency: z.string(),
      maturityDate: CalendarDateApiSchema,
      name: z.string(),
      netEstimatedCents: z.number().int(),
    })
    .nullable(),
  quotes: z.strictObject({
    asOf: z.iso.datetime().nullable(),
    manualCount: z.number().int(),
    stale: z.boolean(),
    withoutPrice: z.number().int(),
  }),
  resultBasisPoints: z.number().int().nullable(),
  resultCents: z.number().int(),
});
export type InvestmentsDashboardOutputType = z.infer<typeof InvestmentsDashboardApiSchema>;
export type InvestmentsSummaryOutputType = z.infer<typeof InvestmentsSummaryApiSchema>;

export const TickerSearchQuerySchema = z.object({
  market: z.enum(QuoteMarket),
  q: z.string().trim().min(2).max(20),
});
export const TickerSearchApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      assetClass: z.enum(InvestmentAssetClass).nullable(),
      changePercent: z.string().nullable(),
      currency: z.string(),
      exchange: z.string(),
      logoUrl: z.string().nullable(),
      market: z.enum(QuoteMarket),
      name: z.string().nullable(),
      price: z.string(),
      ticker: z.string(),
    }),
  ),
});
export const RefreshQuotesApiSchema = z.strictObject({
  assetIds: z.array(z.uuid()).max(200).optional(),
});
export const RefreshQuotesOutputApiSchema = z.strictObject({
  fx: z.strictObject({ pair: z.string(), quotedAt: z.iso.datetime(), rate: z.string() }).nullable(),
  nextRefreshAt: z.iso.datetime(),
  quotes: z.array(QuoteApiSchema),
});
export const PriceHistoryQuerySchema = z.object({
  range: z.enum(['1M', '1Y', '6M', 'ALL']).default('1Y'),
});
export const PriceHistoryApiSchema = z.strictObject({
  currency: z.string(),
  historyStartsAt: z.string().nullable(),
  points: z.array(
    z.strictObject({
      date: z.string(),
      fxRate: z.string().nullable(),
      kind: z.enum(['CLOSE', 'OPERATION', 'VALUATION']),
      price: z.string(),
    }),
  ),
});

export type AssetDetailOutputType = z.infer<typeof AssetDetailApiSchema>;
export type AssetItemOutputType = z.infer<typeof AssetItemApiSchema>;
export type CreateAssetApiInput = z.infer<typeof CreateAssetApiSchema>;
export type CreateOperationApiInput = z.infer<typeof CreateOperationApiSchema>;
export type OperationOutputType = z.infer<typeof OperationApiSchema>;
export type PositionOutputType = z.infer<typeof PositionApiSchema>;
export type QuoteOutputType = z.infer<typeof QuoteApiSchema>;
export type UpdateAssetApiInput = z.infer<typeof UpdateAssetApiSchema>;
export type UpdateOperationApiInput = z.infer<typeof UpdateOperationApiSchema>;
export type UpsertValuationApiInput = z.infer<typeof UpsertValuationApiSchema>;
export type ValuationOutputType = z.infer<typeof ValuationApiSchema>;

export class AssetDetailOutput extends createZodDto(AssetDetailApiSchema) {}
export class AssetItemOutput extends createZodDto(AssetItemApiSchema) {}
export class AssetListOutput extends createZodDto(AssetListApiSchema) {}
export class CreateAssetBody extends createZodDto(CreateAssetApiSchema) {}
export class InvestmentsDashboardOutput extends createZodDto(InvestmentsDashboardApiSchema) {}
export class InvestmentsSummaryOutput extends createZodDto(InvestmentsSummaryApiSchema) {}
// Swagger only: the controller validates with the union above (a union cannot be a DTO base class).
const CreateOperationDocSchema = z.object({
  ...CreateTradeApiSchema.partial().shape,
  ...CreateEventApiSchema.partial().shape,
  date: CalendarDateApiSchema,
  type: z.enum(InvestmentOperationType),
});
export class CreateOperationBody extends createZodDto(CreateOperationDocSchema) {}
export class OperationWriteOutput extends createZodDto(OperationWriteApiSchema) {}
export class PriceHistoryOutput extends createZodDto(PriceHistoryApiSchema) {}
export class RefreshQuotesBody extends createZodDto(RefreshQuotesApiSchema) {}
export class RefreshQuotesOutput extends createZodDto(RefreshQuotesOutputApiSchema) {}
export class TickerSearchOutput extends createZodDto(TickerSearchApiSchema) {}
export class UpdateAssetBody extends createZodDto(UpdateAssetApiSchema) {}
export class UpdateOperationBody extends createZodDto(UpdateOperationApiSchema) {}
export class UpsertValuationBody extends createZodDto(UpsertValuationApiSchema) {}
export class ValuationWriteOutput extends createZodDto(ValuationWriteApiSchema) {}
