import { setup, spies } from './index.mocks';

const at = new Date('2026-11-30T14:05:00Z');

describe('MarketDataRepository', () => {
  it('SHOULD map usage rows', async () => {
    spies.findUsage.mockResolvedValue([
      {
        calls: 5,
        circuit_open_until: null,
        consecutive_failures: 1,
        last_error: 'LIMIT',
        last_error_at: at,
        last_success_at: null,
        month: '2026-11',
        provider: 'BRAPI',
      },
    ]);

    expect(await setup.findUsage('2026-11')).toEqual([
      {
        calls: 5,
        circuitOpenUntil: null,
        consecutiveFailures: 1,
        lastError: 'LIMIT',
        lastErrorAt: at,
        lastSuccessAt: null,
        month: '2026-11',
        provider: 'BRAPI',
      },
    ]);
  });

  it('SHOULD map answers, close outcomes AND fetches', async () => {
    spies.findAnswers.mockResolvedValue([
      { answered_at: at, kind: 'FX', market: 'FX', provider: 'PTAX' },
    ]);
    spies.findCloseOutcomes.mockResolvedValue([
      { date: new Date('2026-11-30T00:00:00Z'), market: 'B3', missing: 2 },
    ]);
    spies.findEventFetches.mockResolvedValue([{ fetched_at: at, market: 'B3', ticker: 'PETR4' }]);

    expect(await setup.findAnswers()).toEqual([
      { answeredAt: at, kind: 'FX', market: 'FX', provider: 'PTAX' },
    ]);
    expect(await setup.findCloseOutcomes(2)).toEqual([
      { date: '2026-11-30', market: 'B3', missing: 2 },
    ]);
    expect(await setup.findEventFetches([])).toEqual([
      { fetchedAt: at, market: 'B3', ticker: 'PETR4' },
    ]);
  });

  it('SHOULD delegate writes', async () => {
    await setup.recordCall({ at, circuitMinutes: 60, month: '2026-11', provider: 'YAHOO' });
    await setup.saveAnswer({ answeredAt: at, kind: 'FX', market: 'FX', provider: 'PTAX' });
    await setup.saveCloseOutcome({ date: '2026-11-30', market: 'B3', missing: 1 });
    await setup.markEventsFetched([], at);
    await setup.markEventErrors([], at);

    expect(spies.recordCall).toHaveBeenCalledTimes(1);
    expect(spies.saveCloseOutcome).toHaveBeenCalledWith({
      date: new Date('2026-11-30T00:00:00.000Z'),
      market: 'B3',
      missing: 1,
    });
    expect(spies.markEventsFetched).toHaveBeenCalledWith([], at);
  });
});
