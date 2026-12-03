import {
  MarketDataKind,
  MarketDataMarket,
  MarketDataProvider,
} from '@investment/domain/enum/MarketData';

const { AWESOMEAPI, B3, BRAPI, FINNHUB, NASDAQ, PTAX, YAHOO } = MarketDataProvider;

// Spec 132 FR 3: the ordered chain of providers per kind of data and market.
const CHAINS: Record<string, MarketDataProvider[]> = {
  [`${MarketDataKind.CORPORATE}:B3`]: [B3, YAHOO],
  [`${MarketDataKind.CORPORATE}:US`]: [YAHOO, FINNHUB],
  [`${MarketDataKind.FX}:FX`]: [AWESOMEAPI, PTAX],
  [`${MarketDataKind.INCOME}:B3`]: [B3, YAHOO],
  [`${MarketDataKind.INCOME}:US`]: [YAHOO, FINNHUB],
  // fix-8: payment date of a US dividend, which Yahoo never returns (the chain can take Finnhub after NASDAQ).
  [`${MarketDataKind.INCOME_PAYMENT_DATE}:US`]: [NASDAQ],
  [`${MarketDataKind.QUOTE_CLOSE}:B3`]: [BRAPI, YAHOO],
  [`${MarketDataKind.QUOTE_CLOSE}:US`]: [FINNHUB, YAHOO],
  [`${MarketDataKind.QUOTE_INTRADAY}:B3`]: [YAHOO, BRAPI],
  [`${MarketDataKind.QUOTE_INTRADAY}:US`]: [FINNHUB, YAHOO],
  [`${MarketDataKind.SEARCH}:B3`]: [BRAPI, YAHOO],
  [`${MarketDataKind.SEARCH}:US`]: [FINNHUB, YAHOO],
  [`${MarketDataKind.VALIDATION}:B3`]: [BRAPI, YAHOO],
  [`${MarketDataKind.VALIDATION}:US`]: [FINNHUB, YAHOO],
};

export function allChains(): {
  chain: MarketDataProvider[];
  kind: MarketDataKind;
  market: MarketDataMarket;
}[] {
  return Object.entries(CHAINS).map(([key, chain]) => {
    const [kind, market] = key.split(':');

    return { chain: [...chain], kind: kind as MarketDataKind, market: market as MarketDataMarket };
  });
}
export function chainFor(kind: MarketDataKind, market: MarketDataMarket): MarketDataProvider[] {
  return [...(CHAINS[`${kind}:${market}`] ?? [])];
}

// The kinds a provider takes part in (status payload `serves`).
export function kindsServedBy(provider: MarketDataProvider): MarketDataKind[] {
  return [
    ...new Set(
      allChains()
        .filter(({ chain }) => chain.includes(provider))
        .map(({ kind }) => kind),
    ),
  ];
}
