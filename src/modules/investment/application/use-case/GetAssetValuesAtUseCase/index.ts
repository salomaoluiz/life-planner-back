import { Inject } from '@nestjs/common';

import {
  FxCurve,
  ValuationInput,
  valueAssetAt,
} from '@investment/application/service/PortfolioValuation';
import { QuoteContextLoader, USD_BRL } from '@investment/application/service/QuoteContext';
import { AssetListRow } from '@investment/domain/entity/AssetEntity';
import { InvestmentAssetStatus, InvestmentOperationType } from '@investment/domain/enum';
import { IInvestmentRepository, IQuoteRepository, QuoteKey } from '@investment/domain/repository';
import { marketOfClass } from '@investment/domain/service/QuoteResolver';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface AssetSavingsValue {
  archived: boolean;
  assetClass: string;
  // BRL cents of the BUY operations in the contribution period (gross).
  contribution: number;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  // Spec 168 FR 4: a USD asset with no dollar rate on the last asked day (its value counts 0).
  rateMissing: boolean;
  // BRL cents at each asked date: position × price, the estimated net of a calculated title, the latest manual value.
  valueKind: string;
  values: Record<string, number>;
}
export interface GetAssetValuesAtInput {
  assetIds: string[];
  // `YYYY-MM-DD` days the value is asked for (today or past).
  dates: string[];
  // The period of the BUY contributions (inclusive), or null.
  contributions: { from: string; to: string } | null;
  today: string;
}

// Days before the earliest date the closes are read from, so the latest close on or before it is found.
const CLOSE_LOOKBACK_DAYS = 20;

// Spec 161 FR 8, 12, 13: `valueAssetAt` (spec 110) for assets × dates and the BUY gross of a period. Every data set is
// read ONCE (assets with operations, quotes, valuations, closes, the dollar), so the number of queries does not depend
// on the number of assets or dates.
export class GetAssetValuesAtUseCase implements UseCaseWithParams<
  GetAssetValuesAtInput,
  AssetSavingsValue[]
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IQuoteRepository') private readonly quoteRepository: IQuoteRepository,
    private readonly quotes: QuoteContextLoader,
  ) {}

  private async closes(rows: AssetListRow[], from: string, to: string) {
    const keys = new Map<string, QuoteKey>();

    for (const row of rows) {
      const market = marketOfClass(row.assetClass);

      if (market && row.ticker) {
        keys.set(`${market}:${row.ticker}`, { market, ticker: row.ticker });
      }
    }

    return keys.size === 0
      ? []
      : this.quoteRepository.findHistoryBatch([...keys.values()], from, to);
  }

  async execute(params: GetAssetValuesAtInput): Promise<AssetSavingsValue[]> {
    const ids = [...new Set(params.assetIds)];

    if (ids.length === 0) {
      return [];
    }

    const rows = await this.investment.findAssetRowsByIds(ids);

    if (rows.length === 0) {
      return [];
    }

    // Only the owner and status of the assets are needed (a source check): no market data is read.
    if (params.dates.length === 0 && !params.contributions) {
      return rows.map((row) => ({
        archived: row.status !== InvestmentAssetStatus.ACTIVE,
        assetClass: row.assetClass,
        contribution: 0,
        id: row.id,
        name: row.name,
        owner: row.owner,
        ownerId: row.ownerId,
        rateMissing: false,
        valueKind: 'COST',
        values: {},
      }));
    }

    const earliest = [...params.dates].sort()[0] ?? params.today;
    const latest = [...params.dates, params.today].sort().reverse()[0] ?? params.today;
    const from = shiftDays(earliest, -CLOSE_LOOKBACK_DAYS);
    const [context, valuations, closes, fx] = await Promise.all([
      this.quotes.load(rows),
      this.investment.findValuationsByAssets(rows.map((row) => row.id)),
      this.closes(rows, from, latest),
      this.fxCurve(rows, from, latest),
    ]);
    const curve: FxCurve = { current: context.fx?.rate ?? null, rates: fx };

    return rows.map((row) => {
      const input = toInput(row, {
        closes,
        context,
        today: params.today,
        valuations: valuations.get(row.id) ?? (row.latestValuation ? [row.latestValuation] : []),
      });
      const values: Record<string, number> = {};
      let kind = 'COST';
      let rateMissing = false;

      for (const date of params.dates) {
        const value = valueAssetAt(input, date, curve);

        values[date] = value.valueBrl;
        kind = value.valueKind;
        rateMissing = value.missingFx;
      }

      return {
        archived: row.status !== InvestmentAssetStatus.ACTIVE,
        assetClass: row.assetClass,
        contribution: params.contributions ? contributionOf(row, params.contributions) : 0,
        id: row.id,
        name: row.name,
        owner: row.owner,
        ownerId: row.ownerId,
        rateMissing,
        valueKind: kind,
        values,
      };
    });
  }

  private async fxCurve(rows: AssetListRow[], from: string, to: string): Promise<FxCurve['rates']> {
    if (!rows.some((row) => row.currency === 'USD')) {
      return [];
    }

    const [seed, history] = await Promise.all([
      this.quoteRepository.findFxOnOrBefore(USD_BRL, from),
      this.quoteRepository.findFxHistory(USD_BRL, from, to),
    ]);

    return [
      ...(seed === undefined ? [] : [{ date: from, rate: seed }]),
      ...history.map((row) => ({ date: row.date, rate: row.rate })),
    ].sort((a, b) => a.date.localeCompare(b.date));
  }
}

function contributionOf(row: AssetListRow, period: { from: string; to: string }): number {
  return row.operations
    .filter(
      (operation) =>
        operation.type === InvestmentOperationType.BUY &&
        operation.date >= period.from &&
        operation.date <= period.to,
    )
    .reduce((sum, operation) => {
      if (row.currency !== 'USD') {
        return sum + operation.gross;
      }

      return operation.fxRate === null
        ? sum
        : sum + Math.round(operation.gross * Number(operation.fxRate));
    }, 0);
}
function shiftDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);

  moved.setUTCDate(moved.getUTCDate() + days);

  return moved.toISOString().slice(0, 10);
}
function toInput(
  row: AssetListRow,
  data: {
    closes: Awaited<ReturnType<IQuoteRepository['findHistoryBatch']>>;
    context: Awaited<ReturnType<QuoteContextLoader['load']>>;
    today: string;
    valuations: ValuationInput['valuations'];
  },
): ValuationInput {
  const { latestValuation, operations, ...asset } = row;
  void latestValuation;

  const market = marketOfClass(asset.assetClass);
  const stored =
    market && asset.ticker
      ? data.closes
          .filter((close) => close.market === market && close.ticker === asset.ticker)
          .map((close) => ({ close: close.close, date: close.date }))
      : [];
  const quote =
    market && asset.ticker ? data.context.quotes.get(`${market}:${asset.ticker}`) : undefined;
  const closes = [
    ...stored,
    // The current quote stands for today when the history has no close of the day yet.
    ...(quote && !quote.unavailable && !stored.some((close) => close.date >= data.today)
      ? [{ close: quote.price, date: data.today }]
      : []),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return {
    asset,
    closes,
    fixedIncome: data.context.fixedIncome.get(asset.id),
    indexes: data.context.indexes,
    operations,
    valuations: data.valuations,
  };
}
