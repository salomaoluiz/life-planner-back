import { Inject, Injectable } from '@nestjs/common';

import { SearchTickersInput, SearchTickersSchema } from '@investment/application/dto/Quotes';
import { SourceChain } from '@investment/application/service/SourceChain';
import { sourceUnavailable } from '@investment/application/service/TickerValidator';
import { InvestmentAssetClass } from '@investment/domain/enum';
import { MarketDataKind, MarketDataProvider } from '@investment/domain/enum/MarketData';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { classOfTickerKind } from '@investment/domain/service/TickerKind';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import {
  IBrapiQuotes,
  IFinnhubQuotes,
  IYahooQuotes,
  TickerSearchResult,
} from '@shared/infra/quotes/types';
import { validate } from '@shared/infra/validation';

const CACHE_TTL_MS = 10 * 60 * 1000;
const CURRENCY: Record<QuoteMarket, string> = { [QuoteMarket.B3]: 'BRL', [QuoteMarket.US]: 'USD' };

export interface TickerSearchItem {
  // Spec 111 rule 3: the class the ticker belongs to; `null` when none applies or the kind is unknown.
  assetClass: InvestmentAssetClass | null;
  changePercent: null | string;
  currency: string;
  exchange: string;
  logoUrl: null | string;
  market: QuoteMarket;
  name: null | string;
  price: string;
  ticker: string;
}

interface CacheEntry {
  at: number;
  items: TickerSearchItem[];
}

// Spec 104 FR 23, 26: ticker autocomplete; results are kept 10 minutes per (market, query) to save quota.
@Injectable()
export class SearchTickersUseCase implements UseCaseWithParams<
  SearchTickersInput,
  TickerSearchItem[]
> {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @Inject('IBrapiQuotes') private readonly brapi: IBrapiQuotes,
    @Inject('IFinnhubQuotes') private readonly finnhub: IFinnhubQuotes,
    @Inject('IYahooQuotes') private readonly yahoo: IYahooQuotes,
    private readonly chain: SourceChain,
  ) {}

  async execute(params: SearchTickersInput): Promise<TickerSearchItem[]> {
    const input = validate(SearchTickersSchema, params);
    const key = `${input.market}:${input.q.toLowerCase()}`;
    const cached = this.cache.get(key);

    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.items;
    }

    let answer: TickerSearchResult;

    try {
      // Spec 132 FR 6: brapi's ONE `/quote/list` call (or Yahoo / Finnhub when it is out of quota).
      ({ value: answer } = await this.chain.runOne<TickerSearchResult>({
        caller: 'USER',
        fetch: async (provider) => {
          if (provider === MarketDataProvider.BRAPI) {
            return this.brapi.searchWithKinds(input.q);
          }
          if (provider === MarketDataProvider.YAHOO) {
            return this.yahoo.search(input.q, input.market);
          }

          return { kinds: {}, results: await this.finnhub.search(input.q) };
        },
        kind: MarketDataKind.SEARCH,
        market: input.market,
      }));
    } catch {
      throw sourceUnavailable();
    }

    const { kinds, results } = answer;
    const items = results.map((result) => ({
      assetClass:
        input.market === QuoteMarket.B3
          ? classOfTickerKind(kinds[result.ticker] ?? 'UNKNOWN')
          : InvestmentAssetClass.FOREIGN_STOCK,
      changePercent: result.changePercent,
      currency: CURRENCY[input.market],
      exchange: input.market,
      logoUrl: result.logoUrl,
      market: input.market,
      name: result.name,
      price: result.price,
      ticker: result.ticker,
    }));

    this.cache.set(key, { at: Date.now(), items });

    return items;
  }
}
