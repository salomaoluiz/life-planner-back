import { Inject, Injectable } from '@nestjs/common';

import {
  FetchMarketEventsUseCase,
  MarketEventsFetched,
} from '@investment/application/use-case/FetchMarketEventsUseCase';
import { EventSuggestionInputs } from '@investment/domain/entity/CorporateEventEntity';
import { InvestmentCorporateEventType, isEventType } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { ICorporateEventRepository } from '@investment/domain/repository';
import { unitStepOf } from '@investment/domain/service/CorporateEventMath';
import {
  CorporateMatcherAsset,
  matchEventSuggestions,
} from '@investment/domain/service/CorporateEventSuggestionMatcher';
import { addDays, marketDateOf } from '@investment/domain/service/MarketDate';
import { calculatePosition } from '@investment/domain/service/PositionCalculator';
import { UseCase } from '@shared/application/use-case/types';

// One advisory lock for the whole run, so two instances never fetch the same sources at the same time.
const LOCK_KEY = 108001;
const LOOKBACK_DAYS = 400;

export interface RefreshCorporateEventsResult {
  created: number;
  fetched: number;
  skipped: boolean;
}

function toMatcherAsset(asset: EventSuggestionInputs['assets'][number]): CorporateMatcherAsset {
  const { operations } = asset;
  const step = unitStepOf(asset.assetClass);
  const buys = operations
    .filter((operation) => operation.type === 'BUY')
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

// Spec 108 FR 22-25: the second step of the events run, after 107's income step. The only path that calls the
// providers for corporate events; reads never do.
@Injectable()
export class RefreshCorporateEventsUseCase implements UseCase<RefreshCorporateEventsResult> {
  constructor(
    @Inject('ICorporateEventRepository') private readonly events: ICorporateEventRepository,
    private readonly fetchEvents: FetchMarketEventsUseCase,
  ) {}

  async execute(fetched?: MarketEventsFetched): Promise<RefreshCorporateEventsResult> {
    const result: RefreshCorporateEventsResult = { created: 0, fetched: 0, skipped: false };
    const ran = await this.events.runExclusive(LOCK_KEY, async () => {
      const today = marketDateOf(new Date(), QuoteMarket.B3);
      const { corporate: rows, keys } = fetched ?? (await this.fetchEvents.execute());

      result.fetched = await this.events.upsertEvents(rows);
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
      this.events.findSuggestionInputs(keys),
      this.events.findEvents(keys, addDays(today, -LOOKBACK_DAYS)),
    ]);
    const suggestions = matchEventSuggestions({
      assets: inputs.assets.map((asset) => toMatcherAsset(asset)),
      entered: inputs.assets.flatMap((asset) =>
        asset.operations
          .filter((operation) => isEventType(operation.type))
          .map((operation) => ({
            assetId: asset.assetId,
            date: operation.date,
            type: InvestmentCorporateEventType[
              operation.type as keyof typeof InvestmentCorporateEventType
            ],
          })),
      ),
      events,
      existing: new Set(inputs.existing),
      today,
    });

    return this.events.createSuggestions(
      suggestions.map((suggestion) => ({
        assetId: suggestion.assetId,
        eventId: suggestion.eventId,
        quantity: suggestion.quantity.toString(),
      })),
    );
  }
}
