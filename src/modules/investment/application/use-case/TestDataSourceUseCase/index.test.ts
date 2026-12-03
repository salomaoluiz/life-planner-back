import { ConflictException, ForbiddenException, HttpException } from '@nestjs/common';

import { QuoteSourceLimitError } from '@shared/infra/quotes/types';

import { setup, spies } from './index.mocks';

const owners = [{ owner: 'USER', ownerId: 'u1' }] as never;

async function run(provider: string, userId = 'u1') {
  return setup.execute({ accessibleOwners: owners, provider: provider as never, userId });
}

describe('TestDataSourceUseCase', () => {
  it.each([
    ['BRAPI', 'brapi', 'getQuotes', ['PETR4']],
    ['FINNHUB', 'finnhub', 'getQuotes', ['AAPL']],
    ['NASDAQ', 'nasdaq', 'getDividends', 'AAPL'],
    ['YAHOO', 'yahoo', 'getQuotes', ['PETR4'], 'B3'],
    ['B3', 'b3', 'getEvents', 'PETR4'],
    ['AWESOMEAPI', 'fx', 'getUsdBrl'],
    ['PTAX', 'ptax', 'getUsdBrl'],
  ] as const)('SHOULD make ONE fixed call for %s', async (provider, key, method, ...args) => {
    (spies[key] as unknown as Record<string, jest.Mock>)[method].mockResolvedValue([]);

    const result = await run(provider);

    expect(result).toMatchObject({ error: null, ok: true });
    expect((spies[key] as unknown as Record<string, jest.Mock>)[method]).toHaveBeenCalledWith(
      ...args,
    );
  });

  it('SHOULD answer ok:false with the error code WHEN the provider fails', async () => {
    spies.brapi.getQuotes.mockRejectedValue(new QuoteSourceLimitError('Quote source answered 429'));

    expect(await run('BRAPI')).toMatchObject({ error: 'LIMIT', ok: false });
  });

  it('SHOULD answer 403 WHEN the user is not an investor', async () => {
    spies.access.assertInvestor.mockRejectedValue(new ForbiddenException());

    await expect(run('YAHOO')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('SHOULD answer 429 REFRESH_TOO_SOON with retryAfterSeconds on a second test within a minute', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-30T14:00:00Z'));
    spies.yahoo.getQuotes.mockResolvedValue([]);

    await run('YAHOO');
    jest.setSystemTime(new Date('2026-11-30T14:00:20Z'));

    await expect(run('YAHOO')).rejects.toMatchObject({
      response: { code: 'REFRESH_TOO_SOON', retryAfterSeconds: 40 },
    });
    await expect(run('YAHOO')).rejects.toBeInstanceOf(HttpException);
    await expect(run('YAHOO', 'u2')).resolves.toMatchObject({ ok: true });

    jest.setSystemTime(new Date('2026-11-30T14:01:01Z'));
    await expect(run('YAHOO')).resolves.toMatchObject({ ok: true });
    jest.useRealTimers();
  });

  it('SHOULD answer 409 PROVIDER_DISABLED WHEN the provider is off by env or token', async () => {
    const { Test } = await import('@nestjs/testing');
    const { DataSourceAccess } = await import('@investment/application/service/DataSourceAccess');
    const { SourceChain } = await import('@investment/application/service/SourceChain');
    const { EnvService } = await import('@shared/infra/env/env.service');
    const { TestDataSourceUseCase } = await import('./index');
    const module = await Test.createTestingModule({
      providers: [
        TestDataSourceUseCase,
        { provide: 'IBrapiQuotes', useValue: spies.brapi },
        { provide: 'IFinnhubQuotes', useValue: spies.finnhub },
        { provide: 'INasdaqQuotes', useValue: spies.nasdaq },
        { provide: 'IYahooQuotes', useValue: spies.yahoo },
        { provide: 'IB3Events', useValue: spies.b3 },
        { provide: 'IFxRates', useValue: spies.fx },
        { provide: 'IPtaxRates', useValue: spies.ptax },
        { provide: DataSourceAccess, useValue: spies.access },
        { provide: SourceChain, useValue: {} },
        { provide: EnvService, useValue: { yahooEnabled: false } },
      ],
    }).compile();

    await expect(
      module
        .get(TestDataSourceUseCase)
        .execute({ accessibleOwners: owners, provider: 'YAHOO' as never, userId: 'u1' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('SHOULD say UNAVAILABLE WHEN the provider is skipped (quota or circuit)', async () => {
    spies.marketData.findUsage.mockResolvedValue([
      {
        calls: 1000,
        circuitOpenUntil: null,
        consecutiveFailures: 0,
        lastError: null,
        lastErrorAt: null,
        lastSuccessAt: null,
        month: '2026-11',
        provider: 'BRAPI',
      },
    ]);

    expect(await run('BRAPI')).toEqual({ error: 'UNAVAILABLE', latencyMs: 0, ok: false });
    expect(spies.brapi.getQuotes).not.toHaveBeenCalled();
  });
});
