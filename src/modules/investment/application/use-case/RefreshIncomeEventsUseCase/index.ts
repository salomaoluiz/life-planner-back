import { Inject, Injectable } from '@nestjs/common';

import {
  FetchMarketEventsUseCase,
  MarketEventsFetched,
} from '@investment/application/use-case/FetchMarketEventsUseCase';
import { IncomeSuggestionInputs } from '@investment/domain/entity/IncomeEntity';
import { InvestmentOperationType } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { IIncomeRepository } from '@investment/domain/repository';
import { unitStepOf } from '@investment/domain/service/CorporateEventMath';
import { MatcherAsset, matchSuggestions } from '@investment/domain/service/IncomeSuggestionMatcher';
import { addDays, marketDateOf } from '@investment/domain/service/MarketDate';
import { calculatePosition } from '@investment/domain/service/PositionCalculator';
import { UseCase } from '@shared/application/use-case/types';

// One advisory lock for the whole run, so two instances never fetch the same sources at the same time.
const LOCK_KEY = 107001;
const LOOKBACK_DAYS = 400;

export interface RefreshIncomeEventsResult {
  created: number;
  fetched: number;
  purged: number;
  skipped: boolean;
}

function toMatcherAsset(asset: IncomeSuggestionInputs['assets'][number]): MatcherAsset {
  const { operations } = asset;
  const step = unitStepOf(asset.assetClass);
  const buys = operations
    .filter((operation) => operation.type === InvestmentOperationType.BUY)
    .map((operation) => operation.date)
    .sort();

  return {
    firstBuyDate: buys[0] ?? null,
    id: asset.assetId,
    market: asset.market,
    positionAt: (date) =>
      calculatePosition(
        operations.filter((operation) => operation.date <= date),
        { step },
      ).quantity,
    ticker: asset.ticker,
  };
}

// Spec 107 FR 23-26: the only path that calls the providers for announced income. Reads never do.
@Injectable()
export class RefreshIncomeEventsUseCase implements UseCase<RefreshIncomeEventsResult> {
  constructor(
    @Inject('IIncomeRepository') private readonly incomes: IIncomeRepository,
    private readonly fetchEvents: FetchMarketEventsUseCase,
  ) {}

  // Spec 132 FR 5: the events job fetches once and hands the result to both steps; alone, this step fetches itself.
  async execute(fetched?: MarketEventsFetched): Promise<RefreshIncomeEventsResult> {
    const result: RefreshIncomeEventsResult = { created: 0, fetched: 0, purged: 0, skipped: false };
    const ran = await this.incomes.runExclusive(LOCK_KEY, async () => {
      const today = marketDateOf(new Date(), QuoteMarket.B3);
      const { income: rows, keys } = fetched ?? (await this.fetchEvents.execute());
      result.fetched = (await this.incomes.upsertEvents(rows)).length;
      // fix-8: runs even when no provider answered, before the matcher.
      result.purged = await this.incomes.deleteStaleSuggestions(today);
      result.created = await this.suggest(keys, today);
    });
    result.skipped = !ran;
    return result;
  }

  private async suggest(
    keys: { market: QuoteMarket; ticker: string }[],
    today: string,
  ): Promise<number> {
    const [inputs, events] = await Promise.all([
      this.incomes.findSuggestionInputs(keys),
      this.incomes.findEvents(keys, addDays(today, -LOOKBACK_DAYS)),
    ]);
    const suggestions = matchSuggestions({
      assets: inputs.assets.map((asset) => toMatcherAsset(asset)),
      events,
      existing: new Set(inputs.existing),
      incomes: inputs.incomes,
      series: inputs.series.map((series) => ({
        assetId: series.assetId,
        rule: {
          endDate: series.endDate,
          exDateOffsetDays: series.exDateOffsetDays,
          firstNumber: series.firstNumber,
          firstPaymentDate: series.firstPaymentDate,
          frequency: series.frequency,
        },
        type: series.type,
      })),
      today,
    });
    return this.incomes.createSuggestions(
      suggestions.map((suggestion) => ({
        assetId: suggestion.assetId,
        eventId: suggestion.eventId,
        quantity: suggestion.quantity.toString(),
      })),
    );
  }
}
