import { MarketDataProvider } from '@investment/domain/enum/MarketData';

import { monthOf } from './index';
import { gateWith, NOW, spies, usage } from './index.mocks';

describe('monthOf', () => {
  it('SHOULD use the São Paulo calendar', () => {
    expect(monthOf(new Date('2026-12-01T01:00:00Z'))).toBe('2026-11');
    expect(monthOf(new Date('2026-12-01T12:00:00Z'))).toBe('2026-12');
  });
});

describe('MarketDataSession.isAllowed', () => {
  it('SHOULD read the usage of the month ONCE', async () => {
    const session = await gateWith().open('JOB', NOW);

    session.isAllowed(MarketDataProvider.YAHOO);
    session.isAllowed(MarketDataProvider.BRAPI);

    expect(spies.findUsage).toHaveBeenCalledTimes(1);
    expect(spies.findUsage).toHaveBeenCalledWith('2026-11');
  });

  it('SHOULD skip providers turned off by env OR without token', async () => {
    const session = await gateWith({
      b3EventsEnabled: false,
      brapiToken: undefined as never,
      finnhubToken: undefined as never,
      ptaxEnabled: false,
      yahooEnabled: false,
    }).open('JOB', NOW);

    for (const provider of [
      MarketDataProvider.B3,
      MarketDataProvider.BRAPI,
      MarketDataProvider.FINNHUB,
      MarketDataProvider.PTAX,
      MarketDataProvider.YAHOO,
    ]) {
      expect(session.isAllowed(provider)).toBe(false);
    }

    expect(session.isAllowed(MarketDataProvider.AWESOMEAPI)).toBe(true);
  });

  it('SHOULD stop jobs at 85% of the brapi limit AND let a user go on until 100%', async () => {
    spies.findUsage.mockResolvedValue([usage({ calls: 850, provider: 'BRAPI' })]);

    expect((await gateWith().open('JOB', NOW)).isAllowed(MarketDataProvider.BRAPI)).toBe(false);
    expect((await gateWith().open('USER', NOW)).isAllowed(MarketDataProvider.BRAPI)).toBe(true);

    spies.findUsage.mockResolvedValue([usage({ calls: 1000, provider: 'BRAPI' })]);

    expect((await gateWith().open('USER', NOW)).isAllowed(MarketDataProvider.BRAPI)).toBe(false);
  });

  it('SHOULD skip a provider while its circuit is open AND use it again after', async () => {
    spies.findUsage.mockResolvedValue([
      usage({ circuitOpenUntil: new Date('2026-11-30T14:30:00Z'), provider: 'YAHOO' }),
    ]);

    expect((await gateWith().open('JOB', NOW)).isAllowed(MarketDataProvider.YAHOO)).toBe(false);
    expect(
      (await gateWith().open('JOB', new Date('2026-11-30T14:31:00Z'))).isAllowed(
        MarketDataProvider.YAHOO,
      ),
    ).toBe(true);
  });
});

describe('MarketDataSession.report', () => {
  it('SHOULD open the circuit on the third consecutive failure', async () => {
    const session = await gateWith().open('JOB', NOW);

    await session.report('YAHOO', 'TIMEOUT');
    await session.report('YAHOO', 'TIMEOUT');

    expect(session.isAllowed(MarketDataProvider.YAHOO)).toBe(true);

    await session.report('YAHOO', 'HTTP_5XX');

    expect(session.isAllowed(MarketDataProvider.YAHOO)).toBe(false);
    expect(spies.recordCall).toHaveBeenCalledTimes(3);
    expect(spies.recordCall).toHaveBeenLastCalledWith(
      expect.objectContaining({ circuitMinutes: 60, errorCode: 'HTTP_5XX', month: '2026-11' }),
    );
  });

  it('SHOULD open the circuit at once on a limit answer', async () => {
    const session = await gateWith().open('JOB', NOW);

    await session.report('BRAPI', 'LIMIT');

    expect(session.isAllowed(MarketDataProvider.BRAPI)).toBe(false);
    expect(spies.recordCall).toHaveBeenCalledWith(expect.objectContaining({ limitReached: true }));
  });

  it('SHOULD close the circuit AND count the call on a success', async () => {
    spies.findUsage.mockResolvedValue([
      usage({ calls: 4, consecutiveFailures: 3, provider: 'YAHOO' }),
    ]);

    const session = await gateWith().open('JOB', NOW);

    await session.report('YAHOO');
    await session.report('YAHOO');

    expect(session.isAllowed(MarketDataProvider.YAHOO)).toBe(true);
    expect(spies.recordCall).toHaveBeenCalledTimes(2);
  });

  it('SHOULD count calls toward the job share inside the same run', async () => {
    spies.findUsage.mockResolvedValue([usage({ calls: 849, provider: 'BRAPI' })]);

    const session = await gateWith().open('JOB', NOW);

    expect(session.isAllowed(MarketDataProvider.BRAPI)).toBe(true);

    await session.report('BRAPI');

    expect(session.isAllowed(MarketDataProvider.BRAPI)).toBe(false);
  });
});
