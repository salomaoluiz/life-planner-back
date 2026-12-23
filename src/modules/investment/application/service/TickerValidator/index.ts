import {
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { HistoryBackfill } from '@investment/application/service/HistoryBackfill';
import { QuoteFetcher } from '@investment/application/service/QuoteFetcher';
import { SourceChain } from '@investment/application/service/SourceChain';
import { MarketDataKind, MarketDataProvider } from '@investment/domain/enum/MarketData';
import { QuoteMarket, QuoteSource } from '@investment/domain/enum/QuoteMarket';
import { marketOfClass } from '@investment/domain/service/QuoteResolver';
import { sectorLabel } from '@investment/domain/service/SectorLabels';
import { classOfTickerKind } from '@investment/domain/service/TickerKind';
import {
  IBrapiQuotes,
  IFinnhubQuotes,
  IYahooQuotes,
  QuoteResult,
  QuoteSourceNoDataError,
  TickerListing,
} from '@shared/infra/quotes/types';

export const TICKER_NOT_FOUND_CODE = 'TICKER_NOT_FOUND';
export const TICKER_CLASS_MISMATCH_CODE = 'TICKER_CLASS_MISMATCH';
export const SOURCE_UNAVAILABLE_CODE = 'QUOTE_SOURCE_UNAVAILABLE';

const SOURCE: Record<string, QuoteSource> = {
  [MarketDataProvider.BRAPI]: QuoteSource.BRAPI,
  [MarketDataProvider.FINNHUB]: QuoteSource.FINNHUB,
  [MarketDataProvider.YAHOO]: QuoteSource.YAHOO,
};
const CLASS_LABEL: Record<string, string> = {
  BR_REIT: 'REITs (FII)',
  BR_STOCK: 'Stocks / ETFs (B3)',
};

// Spec 170: what the validation learned about the ticker besides its existence; the sector label is pt-BR.
export interface ValidatedTicker {
  sector: null | string;
}

export function sourceUnavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: SOURCE_UNAVAILABLE_CODE,
    message: 'The quote source is unavailable. Try again in a moment.',
  });
}

// Spec 104 FR 25: a ticker of a quoted class must exist at the market source. A valid one also stores its first
// quote right away and queues the history backfill, so the asset has a price before the next hourly run.
@Injectable()
export class TickerValidator {
  constructor(
    @Inject('IBrapiQuotes') private readonly brapi: IBrapiQuotes,
    @Inject('IFinnhubQuotes') private readonly finnhub: IFinnhubQuotes,
    @Inject('IYahooQuotes') private readonly yahoo: IYahooQuotes,
    private readonly chain: SourceChain,
    private readonly fetcher: QuoteFetcher,
    private readonly backfill: HistoryBackfill,
  ) {}

  async validate(assetClass: string, ticker: null | string): Promise<ValidatedTicker> {
    const market = marketOfClass(assetClass);

    if (!market || !ticker) {
      return { sector: null };
    }

    let results: QuoteResult[];
    let provider: MarketDataProvider;

    try {
      const answer = await this.chain.runOne<QuoteResult[]>({
        caller: 'USER',
        fetch: async (source) => this.quote(source, market, ticker),
        kind: MarketDataKind.VALIDATION,
        market,
      });

      results = answer.value;
      provider = answer.provider;
    } catch {
      throw sourceUnavailable();
    }

    const found = results.filter((result) => result.ticker === ticker);

    if (found.length === 0) {
      throw new UnprocessableEntityException({
        code: TICKER_NOT_FOUND_CODE,
        message: `No asset found for "${ticker}". Check the ticker or use the Non-listed class.`,
      });
    }

    const sector =
      market === QuoteMarket.B3 ? await this.ensureClassMatches(assetClass, ticker) : null;

    await this.fetcher.save(market, found, new Date(), SOURCE[provider] ?? QuoteSource.BRAPI);
    this.backfill.queue(market, ticker);

    return { sector };
  }

  // Spec 170 FR 24-25: the automatic sector of a B3 ticker from the one brapi list call (null for any other class,
  // when the source has none or fails: a failed call never fails the write).
  async sectorOf(assetClass: string, ticker: null | string): Promise<null | string> {
    if (!ticker || marketOfClass(assetClass) !== QuoteMarket.B3) {
      return null;
    }

    return (await this.listing(ticker))?.sector ?? null;
  }

  // A source that answers "nothing" is a clean "not found", not a failure (the chain only moves on after errors).
  private async quote(
    provider: MarketDataProvider,
    market: QuoteMarket,
    ticker: string,
  ): Promise<QuoteResult[]> {
    if (provider === MarketDataProvider.YAHOO) {
      try {
        return await this.yahoo.getQuotes([ticker], market);
      } catch (error) {
        if (error instanceof QuoteSourceNoDataError) {
          return [];
        }

        throw error;
      }
    }

    return (provider === MarketDataProvider.BRAPI ? this.brapi : this.finnhub).getQuotes([ticker]);
  }

  // Spec 111 rule 5: a B3 ticker of a known kind only saves under the class that kind requires; Fiagro, unknown
  // kinds and a failed kind list (fail open) have no rule. Returns the sector of the same listing (spec 170).
  private async ensureClassMatches(assetClass: string, ticker: string): Promise<null | string> {
    const listing = await this.listing(ticker);
    const expectedClass = classOfTickerKind(listing?.kind ?? 'UNKNOWN');

    if (expectedClass && expectedClass !== assetClass) {
      throw new UnprocessableEntityException({
        code: TICKER_CLASS_MISMATCH_CODE,
        details: { expectedClass },
        message: `"${ticker}" is a ${expectedClass === 'BR_REIT' ? 'FII' : 'stock'} on B3. Use the class ${CLASS_LABEL[expectedClass]}.`,
      });
    }

    return listing?.sector ?? null;
  }

  // ONE brapi `/quote/list` call: the kind and the sector label of the ticker; `undefined` when the call fails.
  private async listing(
    ticker: string,
  ): Promise<{ kind: TickerListing['kind']; sector: null | string } | undefined> {
    try {
      const listings = await this.chain.callProvider(MarketDataProvider.BRAPI, 'USER', async () =>
        this.brapi.getListings(ticker),
      );
      const item = listings?.[ticker];

      return item
        ? { kind: item.kind, sector: item.sector ? sectorLabel(item.sector) : null }
        : undefined;
    } catch {
      return undefined;
    }
  }
}
