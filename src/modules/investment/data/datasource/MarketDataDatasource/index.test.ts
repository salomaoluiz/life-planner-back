import { setup, spies } from './index.mocks';

const at = new Date('2026-11-30T14:05:00Z');
const base = { at, circuitMinutes: 60, month: '2026-11', provider: 'YAHOO' };

describe('MarketDataDatasource reads', () => {
  it('SHOULD read usage of a month, answers AND close outcomes', async () => {
    spies.usageFindMany.mockResolvedValue([{ provider: 'YAHOO' }]);
    spies.answerFindMany.mockResolvedValue([{ kind: 'FX' }]);
    spies.queryRaw.mockResolvedValue([{ market: 'B3' }]);

    expect(await setup.findUsage('2026-11')).toEqual([{ provider: 'YAHOO' }]);
    expect(spies.usageFindMany).toHaveBeenCalledWith({ where: { month: '2026-11' } });
    expect(await setup.findAnswers()).toEqual([{ kind: 'FX' }]);
    expect(await setup.findCloseOutcomes(2)).toEqual([{ market: 'B3' }]);
  });

  it('SHOULD skip the query WHEN there are no keys AND read the fetches otherwise', async () => {
    expect(await setup.findEventFetches([])).toEqual([]);
    expect(spies.fetchFindMany).not.toHaveBeenCalled();

    spies.fetchFindMany.mockResolvedValue([{ ticker: 'PETR4' }]);

    expect(await setup.findEventFetches([{ market: 'B3', ticker: 'PETR4' }])).toEqual([
      { ticker: 'PETR4' },
    ]);
  });
});

describe('MarketDataDatasource.recordCall', () => {
  it('SHOULD write ONE statement per call', async () => {
    await setup.recordCall(base);

    expect(spies.executeRaw).toHaveBeenCalledTimes(1);
    expect(spies.executeRaw.mock.calls[0][0].sql).toContain(
      'ON CONFLICT (provider, month) DO UPDATE',
    );
  });

  it('SHOULD send the error code AND the open circuit time WHEN a limit is reached', async () => {
    await setup.recordCall({ ...base, errorCode: 'LIMIT', limitReached: true });

    const { values } = spies.executeRaw.mock.calls[0][0] as { values: unknown[] };

    expect(values).toContain('LIMIT');
    expect(values).toContainEqual(new Date('2026-11-30T15:05:00Z'));
  });
});

describe('MarketDataDatasource writes', () => {
  it('SHOULD upsert an answer AND a close outcome', async () => {
    await setup.saveAnswer({ answeredAt: at, kind: 'FX', market: 'FX', provider: 'PTAX' });
    await setup.saveCloseOutcome({ date: new Date('2026-11-30'), market: 'B3', missing: 3 });

    expect(spies.answerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kind_market: { kind: 'FX', market: 'FX' } } }),
    );
    expect(spies.closeUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { missing: 3 } }),
    );
  });

  it('SHOULD upsert one fetch row per key for success AND error', async () => {
    const keys = [
      { market: 'B3', ticker: 'PETR4' },
      { market: 'US', ticker: 'AAPL' },
    ];

    await setup.markEventsFetched(keys, at);
    await setup.markEventErrors(keys.slice(0, 1), at);

    expect(spies.fetchUpsert).toHaveBeenCalledTimes(3);
    expect(spies.fetchUpsert.mock.calls[0][0]).toMatchObject({ update: { fetched_at: at } });
    expect(spies.fetchUpsert.mock.calls[2][0]).toMatchObject({ update: { last_error_at: at } });
  });
});
