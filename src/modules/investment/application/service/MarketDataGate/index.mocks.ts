import { ProviderUsage } from '@investment/domain/entity/MarketDataEntity';
import { EnvService } from '@shared/infra/env/env.service';

import { MarketDataGate } from './index';

const NOW = new Date('2026-11-30T14:05:00Z');

function usage(overrides: { provider: string } & Partial<ProviderUsage>): ProviderUsage {
  return {
    calls: 0,
    circuitOpenUntil: null,
    consecutiveFailures: 0,
    lastError: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    month: '2026-11',
    ...overrides,
  };
}

const spies = {
  findUsage: jest.fn(),
  recordCall: jest.fn(),
  saveAnswer: jest.fn(),
};

const env = {
  b3EventsEnabled: true,
  brapiJobSharePercent: 85,
  brapiMonthlyLimit: 1000,
  brapiToken: 'your-brapi-token',
  finnhubToken: 'your-finnhub-token',
  marketDataCircuitMinutes: 60,
  ptaxEnabled: true,
  yahooEnabled: true,
};

function envWith(overrides: Partial<typeof env> = {}): EnvService {
  return { ...env, ...overrides } as unknown as EnvService;
}
function gateWith(overrides: Partial<typeof env> = {}): MarketDataGate {
  return new MarketDataGate(spies as never, envWith(overrides));
}

beforeEach(() => {
  jest.clearAllMocks();
  spies.findUsage.mockResolvedValue([]);
  spies.recordCall.mockResolvedValue(undefined);
  spies.saveAnswer.mockResolvedValue(undefined);
});

export { envWith, gateWith, NOW, spies, usage };
