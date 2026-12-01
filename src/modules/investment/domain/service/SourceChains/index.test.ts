import { MarketDataKind, MarketDataProvider } from '@investment/domain/enum/MarketData';

import { allChains, chainFor, kindsServedBy } from './index';

describe('chainFor', () => {
  it.each([
    [MarketDataKind.QUOTE_INTRADAY, 'B3', ['YAHOO', 'BRAPI']],
    [MarketDataKind.QUOTE_CLOSE, 'B3', ['BRAPI', 'YAHOO']],
    [MarketDataKind.QUOTE_INTRADAY, 'US', ['FINNHUB', 'YAHOO']],
    [MarketDataKind.QUOTE_CLOSE, 'US', ['FINNHUB', 'YAHOO']],
    [MarketDataKind.INCOME, 'B3', ['B3', 'YAHOO']],
    [MarketDataKind.INCOME, 'US', ['YAHOO', 'FINNHUB']],
    [MarketDataKind.CORPORATE, 'B3', ['B3', 'YAHOO']],
    [MarketDataKind.CORPORATE, 'US', ['YAHOO', 'FINNHUB']],
    [MarketDataKind.SEARCH, 'B3', ['BRAPI', 'YAHOO']],
    [MarketDataKind.VALIDATION, 'US', ['FINNHUB', 'YAHOO']],
    [MarketDataKind.FX, 'FX', ['AWESOMEAPI', 'PTAX']],
  ] as const)('SHOULD pin the chain of %s %s', (kind, market, expected) => {
    expect(chainFor(kind, market)).toEqual(expected);
  });

  it('SHOULD return an empty chain WHEN the pair does not exist AND a copy otherwise', () => {
    expect(chainFor(MarketDataKind.FX, 'B3')).toEqual([]);

    chainFor(MarketDataKind.FX, 'FX').pop();

    expect(chainFor(MarketDataKind.FX, 'FX')).toHaveLength(2);
  });
});

describe('allChains AND kindsServedBy', () => {
  it('SHOULD list every pair', () => {
    expect(allChains()).toHaveLength(13);
  });

  it('SHOULD list the kinds of a provider', () => {
    expect(kindsServedBy(MarketDataProvider.PTAX)).toEqual([MarketDataKind.FX]);
    expect(kindsServedBy(MarketDataProvider.B3).sort()).toEqual([
      MarketDataKind.CORPORATE,
      MarketDataKind.INCOME,
    ]);
  });
});
