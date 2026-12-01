import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { QuoteSourceLimitError, QuoteSourceNoDataError } from '@shared/infra/quotes/types';

import { mocks, setup, spies } from './index.mocks';

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-10T22:00:00Z'));
});
afterEach(() => jest.useRealTimers());

describe('FetchMarketEventsUseCase', () => {
  it('SHOULD fetch ONCE per ticker AND build income and corporate rows without the source in the key', async () => {
    spies.b3.getEvents.mockResolvedValue(mocks.events('PETR4'));

    const fetched = await setup.execute();

    expect(spies.b3.getEvents).toHaveBeenCalledTimes(1);
    expect(spies.yahoo.getEvents).not.toHaveBeenCalled();
    expect(fetched.keys).toEqual([{ market: 'B3', ticker: 'PETR4' }]);
    expect(fetched.income).toEqual([
      expect.objectContaining({
        eventKey: 'B3:PETR4:JCP:2026-11-03',
        paymentDate: '2026-11-20',
        source: 'b3',
        type: 'JCP',
      }),
    ]);
    expect(fetched.corporate).toEqual([
      expect.objectContaining({
        eventKey: 'B3:PETR4:SPLIT:2026-10-01',
        ratioTo: '2',
        source: 'b3',
      }),
    ]);
    expect(spies.marketData.markEventsFetched).toHaveBeenCalledWith(
      [{ market: 'B3', ticker: 'PETR4' }],
      expect.any(Date),
    );
    expect(spies.marketData.saveAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'CORPORATE', provider: 'B3' }),
    );
    expect(spies.quotes.runExclusive).toHaveBeenCalledWith(132001, expect.any(Function));
  });

  it('SHOULD ask Yahoo for the tickers B3 knows nothing about (FIIs) AND keep Yahoo rows as dividends without payment date', async () => {
    spies.quotes.findTrackedSymbols.mockResolvedValue(
      mocks.tracked(QuoteMarket.B3, ['PETR4', 'HGLG11']),
    );
    spies.b3.getEvents.mockImplementation(async (ticker: string) => {
      if (ticker === 'HGLG11') {
        throw new QuoteSourceNoDataError('unknown issuer');
      }

      return mocks.events(ticker);
    });
    spies.yahoo.getEvents.mockResolvedValue({
      corporate: [],
      income: [
        {
          amountPerUnit: '1.1',
          currency: 'BRL',
          exDate: '2026-11-05',
          paymentDate: null,
          ticker: 'HGLG11',
          type: 'DIVIDEND',
        },
      ],
    });

    const fetched = await setup.execute();

    expect(spies.yahoo.getEvents).toHaveBeenCalledTimes(1);
    expect(spies.yahoo.getEvents).toHaveBeenCalledWith('HGLG11', 'B3');
    expect(fetched.income.map((row) => row.source)).toEqual(['b3', 'yahoo']);
    expect(fetched.income[1]).toMatchObject({ paymentDate: null, ticker: 'HGLG11' });
  });

  it('SHOULD fetch US tickers from Yahoo first AND create suggestions for them (none existed before)', async () => {
    spies.quotes.findTrackedSymbols.mockResolvedValue(mocks.tracked(QuoteMarket.US, ['AAPL']));
    spies.yahoo.getEvents.mockResolvedValue(mocks.events('AAPL'));

    const fetched = await setup.execute();

    expect(spies.finnhub.getEvents).not.toHaveBeenCalled();
    expect(fetched.income[0].source).toBe('yahoo');
  });

  it('SHOULD go oldest fetch first (never fetched first)', async () => {
    spies.quotes.findTrackedSymbols.mockResolvedValue(
      mocks.tracked(QuoteMarket.B3, ['AAA3', 'BBB3', 'CCC3']),
    );
    spies.marketData.findEventFetches.mockResolvedValue([
      { fetchedAt: new Date('2026-11-09T22:00:00Z'), market: 'B3', ticker: 'AAA3' },
      { fetchedAt: new Date('2026-11-01T22:00:00Z'), market: 'B3', ticker: 'BBB3' },
    ]);
    spies.b3.getEvents.mockImplementation(async (ticker: string) => mocks.events(ticker));

    await setup.execute();

    expect(spies.b3.getEvents.mock.calls.map(([ticker]) => ticker)).toEqual([
      'CCC3',
      'BBB3',
      'AAA3',
    ]);
  });

  it('SHOULD stop a provider on a limit answer, mark the errors AND log once WITHOUT the ticker', async () => {
    spies.quotes.findTrackedSymbols.mockResolvedValue(
      mocks.tracked(QuoteMarket.B3, ['PETR4', 'VALE3']),
    );
    spies.b3.getEvents.mockRejectedValue(new QuoteSourceLimitError('429'));

    const fetched = await setup.execute();

    expect(spies.b3.getEvents).toHaveBeenCalledTimes(1);
    expect(fetched.income).toEqual([]);
    expect(spies.marketData.markEventErrors).toHaveBeenCalledWith(
      [
        { market: 'B3', ticker: 'PETR4' },
        { market: 'B3', ticker: 'VALE3' },
      ],
      expect.any(Date),
    );
    expect(spies.logger.log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(spies.logger.log.mock.calls)).not.toContain('PETR4');
  });

  it('SHOULD return nothing WHEN another instance holds the lock', async () => {
    spies.quotes.runExclusive.mockResolvedValue(false);

    expect(await setup.execute()).toEqual({ corporate: [], income: [], keys: [] });
    expect(spies.b3.getEvents).not.toHaveBeenCalled();
  });

  it('SHOULD fetch nothing WHEN no ticker is tracked', async () => {
    spies.quotes.findTrackedSymbols.mockResolvedValue([]);

    expect((await setup.execute()).keys).toEqual([]);
    expect(spies.marketData.markEventsFetched).not.toHaveBeenCalled();
  });
});
