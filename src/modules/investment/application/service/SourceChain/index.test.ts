import { MarketDataKind, MarketDataProvider } from '@investment/domain/enum/MarketData';
import { reportCall } from '@shared/infra/quotes/call-reporter';
import { QuoteSourceUnavailableError } from '@shared/infra/quotes/types';

import { setup, spies, usage } from './index.mocks';

const base = { caller: 'JOB' as const, kind: MarketDataKind.QUOTE_INTRADAY, market: 'B3' as const };

describe('SourceChain.run', () => {
  it('SHOULD send the tickers the first provider did not return to the next one', async () => {
    const calls: [string, string[]][] = [];
    const result = await setup.run<string>({
      ...base,
      fetch: async (provider, tickers) => {
        calls.push([provider, tickers]);

        return new Map(
          provider === MarketDataProvider.YAHOO
            ? [['AAA3', 'y']]
            : tickers.filter((t) => t !== 'CCC3').map((t) => [t, 'b']),
        ) as Map<string, string>;
      },
      tickers: ['AAA3', 'BBB3', 'CCC3'],
    });

    expect(calls).toEqual([
      ['YAHOO', ['AAA3', 'BBB3', 'CCC3']],
      ['BRAPI', ['BBB3', 'CCC3']],
    ]);
    expect(result.found.get('AAA3')).toEqual({ provider: 'YAHOO', value: 'y' });
    expect(result.found.get('BBB3')?.provider).toBe('BRAPI');
    expect(result.missing).toEqual(['CCC3']);
    expect(result.failed).toEqual([]);
    expect(spies.saveAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'QUOTE_INTRADAY', market: 'B3', provider: 'BRAPI' }),
    );
  });

  it('SHOULD fall to the next provider WHEN one throws AND mark failed WHEN all do', async () => {
    const result = await setup.run<string>({
      ...base,
      fetch: async () => {
        throw new Error('down');
      },
      tickers: ['AAA3'],
    });

    expect(result.failed).toEqual(['AAA3']);
    expect(result.missing).toEqual(['AAA3']);
    expect(spies.saveAnswer).not.toHaveBeenCalled();
  });

  it('SHOULD skip brapi WHEN a job is past the share AND use the order close for the close run', async () => {
    spies.findUsage.mockResolvedValue([usage({ calls: 850, provider: 'BRAPI' })]);

    const providers: string[] = [];

    await setup.run<string>({
      ...base,
      fetch: async (provider) => {
        providers.push(provider);

        return new Map();
      },
      kind: MarketDataKind.QUOTE_CLOSE,
      tickers: ['AAA3'],
    });

    expect(providers).toEqual(['YAHOO']);
  });

  it('SHOULD persist every call the provider reports', async () => {
    await setup.run<string>({
      ...base,
      fetch: async (provider, tickers) => {
        reportCall({ provider });
        reportCall({ errorCode: 'TIMEOUT', provider });

        return new Map(tickers.map((t) => [t, provider]));
      },
      tickers: ['AAA3'],
    });

    expect(spies.recordCall).toHaveBeenCalledTimes(2);
  });

  it('SHOULD do nothing WHEN there are no tickers', async () => {
    const fetch = jest.fn();

    await setup.run({ ...base, fetch, tickers: [] });

    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('SourceChain.runOne', () => {
  it('SHOULD return the first provider that answers AND record the answer', async () => {
    const answer = await setup.runOne({
      caller: 'USER',
      fetch: async (provider) => {
        if (provider === MarketDataProvider.BRAPI) {
          throw new Error('down');
        }

        return 'ok';
      },
      kind: MarketDataKind.SEARCH,
      market: 'B3',
    });

    expect(answer).toEqual({ provider: 'YAHOO', value: 'ok' });
    expect(spies.saveAnswer).toHaveBeenCalledWith(expect.objectContaining({ provider: 'YAHOO' }));
  });

  it('SHOULD use yahoo for a user search WHEN brapi is at 100%', async () => {
    spies.findUsage.mockResolvedValue([usage({ calls: 1000, provider: 'BRAPI' })]);

    const answer = await setup.runOne({
      caller: 'USER',
      fetch: async (provider) => provider,
      kind: MarketDataKind.SEARCH,
      market: 'B3',
    });

    expect(answer.value).toBe('YAHOO');
  });

  it('SHOULD throw the last error WHEN every provider fails AND unavailable WHEN none is allowed', async () => {
    await expect(
      setup.runOne({
        caller: 'USER',
        fetch: async () => {
          throw new Error('last');
        },
        kind: MarketDataKind.SEARCH,
        market: 'B3',
      }),
    ).rejects.toThrow('last');

    await expect(
      setup.runOne({
        caller: 'USER',
        fetch: async () => 'x',
        kind: MarketDataKind.FX,
        market: 'B3',
      }),
    ).rejects.toBeInstanceOf(QuoteSourceUnavailableError);
  });
});
