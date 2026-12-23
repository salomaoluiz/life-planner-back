import { Injectable } from '@nestjs/common';

import {
  AssetDetailOutputType,
  AssetItemOutputType,
  CreateAssetApiInput,
  CreateOperationApiInput,
  InvestmentsDashboardOutputType,
  InvestmentsSummaryOutputType,
  OperationOutputType,
  PositionOutputType,
  QuoteOutputType,
  UpdateAssetApiInput,
  UpdateOperationApiInput,
  UpsertValuationApiInput,
  ValuationOutputType,
} from '@api/investment/v1/dto/investment.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { AssertGoalItemUseCase } from '@finance/application/use-case/AssertGoalItemUseCase';
import { SyncGoalItemsUseCase } from '@finance/application/use-case/SyncGoalItemsUseCase';
import {
  AssetDetailView,
  AssetView,
  ConversionLink,
  EventResult,
  OperationView,
} from '@investment/application/service/AssetView';
import { FixedIncomeView } from '@investment/application/service/FixedIncomeView';
import { OperationWriteResult } from '@investment/application/service/OperationRules';
import { QuoteView } from '@investment/application/service/QuoteView';
import { todayInSaoPaulo } from '@investment/application/service/Today';
import { CreateAssetUseCase } from '@investment/application/use-case/CreateAssetUseCase';
import { CreateEventUseCase } from '@investment/application/use-case/CreateEventUseCase';
import { CreateOperationUseCase } from '@investment/application/use-case/CreateOperationUseCase';
import { DeleteAssetUseCase } from '@investment/application/use-case/DeleteAssetUseCase';
import { DeleteOperationUseCase } from '@investment/application/use-case/DeleteOperationUseCase';
import { DeleteValuationUseCase } from '@investment/application/use-case/DeleteValuationUseCase';
import { GetAssetByIdUseCase } from '@investment/application/use-case/GetAssetByIdUseCase';
import { GetAssetsUseCase } from '@investment/application/use-case/GetAssetsUseCase';
import { GetInvestmentsDashboardUseCase } from '@investment/application/use-case/GetInvestmentsDashboardUseCase';
import { GetInvestmentsHomeSummaryUseCase } from '@investment/application/use-case/GetInvestmentsHomeSummaryUseCase';
import { GetPriceHistoryUseCase } from '@investment/application/use-case/GetPriceHistoryUseCase';
import { MaterializeIncomeSeriesUseCase } from '@investment/application/use-case/MaterializeIncomeSeriesUseCase';
import { RefreshQuotesNowUseCase } from '@investment/application/use-case/RefreshQuotesNowUseCase';
import { SearchTickersUseCase } from '@investment/application/use-case/SearchTickersUseCase';
import { UpdateAssetUseCase } from '@investment/application/use-case/UpdateAssetUseCase';
import { UpdateOperationUseCase } from '@investment/application/use-case/UpdateOperationUseCase';
import { UpsertValuationUseCase } from '@investment/application/use-case/UpsertValuationUseCase';
import { EventData } from '@investment/domain/entity/OperationEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ValuationEntity } from '@investment/domain/entity/ValuationEntity';
import {
  InvestmentAssetStatus,
  InvestmentOperationType,
  isConversionType,
  isEventType,
} from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Decimal8 } from '@shared/infra/decimal';

// `pendingEventSuggestions` comes with the list only (spec 108 FR 32).
export function toAssetItem(
  view: { pendingEventSuggestions?: number } & AssetView,
): AssetItemOutputType {
  const { asset, market, operationCount, position } = view;
  const usd = market.usd?.result ?? null;

  return {
    archivedAt: asset.archivedAt?.toISOString() ?? null,
    assetClass: asset.assetClass,
    averageFxRate: market.usd?.averageFxRate ?? null,
    costBrl: usd?.costBrl ?? null,
    ...(view.convertedFrom?.length
      ? { convertedFrom: view.convertedFrom.map((link) => toConversionLink(link)) }
      : {}),
    ...(view.convertedTo ? { convertedTo: toConversionLink(view.convertedTo) } : {}),
    currency: asset.currency,
    currentPriceSource: market.priceSource,
    fixedIncome: view.fixedIncome ? toFixedIncomeSummary(view.fixedIncome) : null,
    fx: market.fx ? { quotedAt: market.fx.quotedAt.toISOString(), rate: market.fx.rate } : null,
    id: asset.id,
    marketValueBrl: usd?.marketValueBrl ?? null,
    name: asset.name,
    operationCount,
    operationsWithoutFxRate: market.usd?.operationsWithoutFxRate ?? 0,
    owner: asset.owner,
    ownerId: asset.ownerId,
    ...(view.pendingEventSuggestions === undefined
      ? {}
      : { pendingEventSuggestions: view.pendingEventSuggestions }),
    pendingFractionCount: view.pendingFractionCount,
    position: toPosition(position),
    quote: market.quote ? toQuoteOutput(market.quote) : null,
    resultBrl: usd?.resultBrl ?? null,
    resultBrlFromAsset: usd?.resultBrlFromAsset ?? null,
    resultBrlFromFx: usd?.resultBrlFromFx ?? null,
    resultBrlPercent: usd?.resultBrlPercent ?? null,
    score: asset.score,
    sector: asset.sector,
    sectorSource: asset.sectorSource,
    status: asset.status,
    ticker: asset.ticker,
  };
}
// Spec 105 FR 26: the list item carries the summary; the detail adds the history, the lots and the projection.
export function toAssetDetail(view: AssetDetailView): AssetDetailOutputType {
  return {
    item: {
      ...toAssetItem(view),
      fixedIncome: view.fixedIncome ? toFixedIncomeDetail(view.fixedIncome) : null,
      operations: view.operations.map((operation) => toOperation(operation)),
      valuations: view.valuations.map((valuation) => toValuation(valuation)),
    },
  };
}
export function toFixedIncomeDetail(
  view: FixedIncomeView,
): NonNullable<AssetDetailOutputType['item']['fixedIncome']> {
  return {
    ...toFixedIncomeSummary(view),
    adjustments: view.adjustments.map(({ date, grossAmount, id }) => ({ date, grossAmount, id })),
    atMaturity: view.indexMissing ? null : view.atMaturity,
    lots: view.lots,
    rates: view.rates.map(
      ({ annualRate, cdiPercent, effectiveRate, id, mode, spread, startDate }) => ({
        annualRate,
        cdiPercent,
        effectiveRate,
        id,
        mode,
        spread,
        startDate,
      }),
    ),
  };
}
export function toFixedIncomeSummary(view: FixedIncomeView) {
  return {
    currentEffectiveRate: view.currentEffectiveRate,
    indexMissing: view.indexMissing,
    liquidity: view.liquidity,
    liquidityDate: view.liquidityDate,
    maturityDate: view.maturityDate,
    maturityPending: view.maturityPending,
    needsReview: view.needsReview,
    product: view.product,
    taxExempt: view.taxExempt,
    today: view.indexMissing ? null : view.today,
  };
}
export function toOperation(view: OperationView): OperationOutputType {
  const { operation } = view;

  if (isConversionType(operation.type)) {
    return toConversionOperation(view);
  }

  if (view.event && operation.event) {
    return toEventOperation(view, view.event, operation.event);
  }

  return {
    accountId: operation.accountId,
    costRemoved: view.costRemoved,
    date: operation.date,
    fees: operation.fees.map((fee) => ({
      amount: fee.amount,
      description: fee.description,
      id: fee.id,
      kind: fee.kind,
    })),
    feesTotal: operation.feesTotal,
    fxRate: operation.fxRate,
    generateTransaction: operation.generateTransaction,
    gross: operation.gross,
    id: operation.id,
    netAmount: operation.netAmount,
    quantity: operation.quantity.toString(),
    realizedResult: view.realizedResult,
    redemptionKind: operation.redemptionKind,
    total: operation.total,
    transactionId: operation.transactionId,
    type: operation.type,
    unitPrice: operation.unitPrice.toString(),
    ...(operation.fractionOfOperationId
      ? { fractionOfOperationId: operation.fractionOfOperationId }
      : {}),
  };
}
export function toPosition(position: AssetView['position']): PositionOutputType {
  return {
    averagePrice: position.averagePrice,
    cost: position.cost,
    currentUnitPrice: position.currentUnitPrice?.toString() ?? null,
    currentValue: position.currentValue,
    currentValueDate: position.currentValueDate,
    openResult: position.openResult,
    openResultPercent: position.openResultPercent,
    pendingFractions: position.pendingFractions.map((fraction) => ({
      cost: fraction.cost,
      date: fraction.date,
      eventId: fraction.eventId,
      quantity: fraction.quantity.toString(),
    })),
    quantity: position.quantity.toString(),
    realizedResult: position.realizedResult,
  };
}
export function toQuoteOutput(quote: QuoteView): QuoteOutputType {
  return {
    ...quote,
    fetchedAt: quote.fetchedAt.toISOString(),
    quotedAt: quote.quotedAt.toISOString(),
  };
}
export function toValuation(valuation: ValuationEntity): ValuationOutputType {
  return {
    date: valuation.date,
    id: valuation.id,
    source: valuation.source,
    unitPrice: valuation.unitPrice.toString(),
  };
}

// Spec 108 FR 12: an event carries its own fields and the before/after numbers; money fields are left out.
export function toOperationWrite(result: OperationWriteResult) {
  return { item: toOperation(result.operation), position: toPosition(result.asset.position) };
}

function toConversionLink(link: ConversionLink) {
  return {
    assetId: link.assetId,
    conversionId: link.conversionId,
    date: link.date,
    ...(link.ticker ? { ticker: link.ticker } : {}),
  };
}
// Spec 112 FR 22: a conversion operation carries its stored snapshot, not the BUY/SELL fields.
function isEventInput(
  input: CreateOperationApiInput,
): input is Extract<CreateOperationApiInput, { type: 'BONUS' | 'REVERSE_SPLIT' | 'SPLIT' }> {
  return isEventType(input.type);
}
function isOutCash(operation: OperationView['operation']) {
  return operation.total > 0 ? { gross: operation.gross, total: operation.total } : {};
}
function toConversionOperation(view: OperationView): OperationOutputType {
  const { conversion, event, operation } = view;
  const isOut = operation.type === InvestmentOperationType.CONVERSION_OUT;

  return {
    accountId: operation.accountId,
    ...(operation.cashCost === null ? {} : { cashCost: operation.cashCost }),
    ...(conversion
      ? {
          conversion: {
            assetId: conversion.assetId,
            ...(conversion.cashAmount === null ? {} : { cashAmount: conversion.cashAmount }),
            ...(conversion.cashReferenceUnitValue
              ? { cashReferenceUnitValue: conversion.cashReferenceUnitValue.toString() }
              : {}),
            conversionId: conversion.conversionId,
            locked: conversion.locked,
            ratioFrom: conversion.ratioFrom.toString(),
            ratioTo: conversion.ratioTo.toString(),
            ...(conversion.ticker ? { ticker: conversion.ticker } : {}),
          },
        }
      : {}),
    conversionCost: operation.conversionCost ?? 0,
    costRemoved: view.costRemoved,
    date: operation.date,
    fees: [],
    generateTransaction: operation.generateTransaction,
    id: operation.id,
    quantity: operation.quantity.toString(),
    realizedResult: view.realizedResult,
    transactionId: operation.transactionId,
    type: operation.type,
    ...(isOut
      ? isOutCash(operation)
      : {
          fractionCost: operation.fractionCost ?? 0,
          fractionQuantity: (operation.fractionQuantity ?? Decimal8.zero()).toString(),
        }),
    ...(event
      ? {
          averagePriceAfter: event.averagePriceAfter,
          averagePriceBefore: event.averagePriceBefore,
          quantityAfter: event.quantityAfter.toString(),
          quantityBefore: event.quantityBefore.toString(),
        }
      : {}),
  };
}
function toEventOperation(
  view: OperationView,
  result: EventResult,
  event: EventData,
): OperationOutputType {
  const { operation } = view;

  return {
    averagePriceAfter: result.averagePriceAfter,
    averagePriceBefore: result.averagePriceBefore,
    costRemoved: null,
    date: operation.date,
    fees: [],
    fractionCost: result.fractionCost,
    fractionQuantity: result.fractionQuantity.toString(),
    id: operation.id,
    quantityAfter: result.quantityAfter.toString(),
    quantityBefore: result.quantityBefore.toString(),
    realizedResult: null,
    type: operation.type,
    ...(event.kind === 'BONUS'
      ? {
          bonusPercent: event.percent.toString(),
          ...(event.unitCost ? { bonusUnitCost: event.unitCost.toString() } : {}),
        }
      : { ratioFrom: event.ratioFrom.toString(), ratioTo: event.ratioTo.toString() }),
  };
}

@Injectable()
export class InvestmentService {
  constructor(
    private readonly assertGoalItemUseCase: AssertGoalItemUseCase,
    private readonly syncGoalItemsUseCase: SyncGoalItemsUseCase,
    private readonly createAssetUseCase: CreateAssetUseCase,
    private readonly createEventUseCase: CreateEventUseCase,
    private readonly createOperationUseCase: CreateOperationUseCase,
    private readonly deleteAssetUseCase: DeleteAssetUseCase,
    private readonly deleteOperationUseCase: DeleteOperationUseCase,
    private readonly deleteValuationUseCase: DeleteValuationUseCase,
    private readonly getAssetByIdUseCase: GetAssetByIdUseCase,
    private readonly getAssetsUseCase: GetAssetsUseCase,
    private readonly getInvestmentsDashboardUseCase: GetInvestmentsDashboardUseCase,
    private readonly getInvestmentsHomeSummaryUseCase: GetInvestmentsHomeSummaryUseCase,
    private readonly getPriceHistoryUseCase: GetPriceHistoryUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly materializeIncomeSeriesUseCase: MaterializeIncomeSeriesUseCase,
    private readonly refreshQuotesNowUseCase: RefreshQuotesNowUseCase,
    private readonly searchTickersUseCase: SearchTickersUseCase,
    private readonly updateAssetUseCase: UpdateAssetUseCase,
    private readonly updateOperationUseCase: UpdateOperationUseCase,
    private readonly upsertValuationUseCase: UpsertValuationUseCase,
  ) {}

  async createAsset(userId: string, input: CreateAssetApiInput): Promise<AssetItemOutputType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    return toAssetItem(await this.createAssetUseCase.execute({ ...input, accessibleOwners }));
  }

  async createOperation(
    userId: string,
    assetId: string,
    input: CreateOperationApiInput,
  ): Promise<ReturnType<typeof toOperationWrite>> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    // Spec 168 FR 17: a goal item is recorded by a BUY only (422 INBOX_ITEM_KIND_MISMATCH otherwise); it must be OPEN.
    const goalId = input.inboxItemId
      ? await this.assertGoalItemUseCase.execute({
          accessibleOwners,
          id: input.inboxItemId,
          operation: input.type === 'BUY' ? 'BUY' : 'OTHER',
        })
      : undefined;
    const written = isEventInput(input)
      ? toOperationWrite(
          await this.createEventUseCase.execute({ ...input, accessibleOwners, assetId }),
        )
      : toOperationWrite(
          await this.createOperationUseCase.execute({ ...input, accessibleOwners, assetId }),
        );

    // The item is never marked recorded by the create itself: the recalculation lowers or completes it, in the same
    // ambient transaction the route's `@RecordsActivity` opened.
    if (goalId) {
      await this.syncGoalItemsUseCase.execute({ goalIds: [goalId], today: todayInSaoPaulo() });
    }

    return written;
  }

  async deleteAsset(userId: string, id: string): Promise<void> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    await this.deleteAssetUseCase.execute({ accessibleOwners, id });
  }

  async deleteOperation(userId: string, id: string): Promise<void> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    await this.deleteOperationUseCase.execute({ accessibleOwners, id });
  }

  async deleteValuation(userId: string, id: string): Promise<void> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    await this.deleteValuationUseCase.execute({ accessibleOwners, id });
  }

  async findAssetById(userId: string, id: string) {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    // Spec 115 FR 18: the planned occurrences of the month exist before the asset is read.
    await this.materializeIncomeSeriesUseCase.execute({
      accessibleOwners,
      today: todayInSaoPaulo(),
    });

    const view = await this.getAssetByIdUseCase.execute({ accessibleOwners, id });
    return toAssetDetail(view);
  }

  async findAssets(
    userId: string,
    query: { ownerId?: string; status?: InvestmentAssetStatus },
  ): Promise<{ items: AssetItemOutputType[] }> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const views = await this.getAssetsUseCase.execute({ accessibleOwners, ...query });
    return { items: views.map((view) => toAssetItem(view)) };
  }

  async priceHistory(userId: string, id: string, range: '1M' | '1Y' | '6M' | 'ALL') {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    return this.getPriceHistoryUseCase.execute({ accessibleOwners, id, range });
  }

  async refreshQuotes(userId: string, assetIds?: string[]) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const result = await this.refreshQuotesNowUseCase.execute({
      accessibleOwners,
      assetIds,
      userId,
    });

    return {
      fx: result.fx
        ? { pair: result.fx.pair, quotedAt: result.fx.quotedAt.toISOString(), rate: result.fx.rate }
        : null,
      nextRefreshAt: result.nextRefreshAt.toISOString(),
      quotes: result.quotes.map((quote) => toQuoteOutput(quote)),
    };
  }

  async searchTickers(query: { market: QuoteMarket; q: string }) {
    return { items: await this.searchTickersUseCase.execute(query) };
  }

  async updateAsset(
    userId: string,
    id: string,
    input: UpdateAssetApiInput,
  ): Promise<AssetItemOutputType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    return toAssetItem(await this.updateAssetUseCase.execute({ ...input, accessibleOwners, id }));
  }

  async updateOperation(userId: string, id: string, input: UpdateOperationApiInput) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    return toOperationWrite(
      await this.updateOperationUseCase.execute({ ...input, accessibleOwners, id }),
    );
  }

  async upsertValuation(
    userId: string,
    assetId: string,
    date: string,
    input: UpsertValuationApiInput,
  ) {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const result = await this.upsertValuationUseCase.execute({
      accessibleOwners,
      assetId,
      date,
      unitPrice: input.unitPrice,
    });
    return { item: toValuation(result.valuation), position: toPosition(result.asset.position) };
  }
  // Spec 110: the investments overview of a period, consolidated in BRL.
  async getDashboard(
    userId: string,
    ownerIds: string[],
    from: string,
    to: string,
    today: string,
  ): Promise<InvestmentsDashboardOutputType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    return this.getInvestmentsDashboardUseCase.execute({
      accessibleOwners,
      from,
      ownerIds,
      to,
      today,
    });
  }
  // Spec 109: the home section, already consolidated in BRL.
  async getSummary(
    userId: string,
    ownerIds: string[],
    today: string,
  ): Promise<InvestmentsSummaryOutputType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);

    // Spec 134 FR 2: the planned occurrences of the month exist before the summary counts them.
    await this.materializeIncomeSeriesUseCase.execute({
      accessibleOwners,
      today: todayInSaoPaulo(),
    });

    const summary = await this.getInvestmentsHomeSummaryUseCase.execute({
      accessibleOwners,
      ownerIds,
      today,
    });

    return {
      ...summary,
      quotes: { ...summary.quotes, asOf: summary.quotes.asOf?.toISOString() ?? null },
    };
  }
  // Resolved on every request: the caller plus every family they own or joined.
  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);
    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }
}
