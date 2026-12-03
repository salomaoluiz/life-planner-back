import { Test } from '@nestjs/testing';

import { DataSourceAccess } from '@investment/application/service/DataSourceAccess';
import { EnvService } from '@shared/infra/env/env.service';

import { GetDataSourcesUseCase } from './index';

export const spies = {
  access: { assertInvestor: jest.fn() },
  marketData: { findAnswers: jest.fn(), findUsage: jest.fn() },
};

const env = {
  b3EventsEnabled: true,
  brapiJobSharePercent: 85,
  brapiMonthlyLimit: 1000,
  brapiToken: 'your-brapi-token',
  finnhubToken: 'your-finnhub-token',
  nasdaqEnabled: true,
  ptaxEnabled: true,
  yahooEnabled: true,
};

export function usage(provider: string, overrides: Record<string, unknown> = {}) {
  return {
    calls: 0,
    circuitOpenUntil: null,
    consecutiveFailures: 0,
    lastError: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    month: '2026-11',
    provider,
    ...overrides,
  };
}

export let setup: GetDataSourcesUseCase;

export async function build(envOverrides: Record<string, unknown> = {}) {
  const module = await Test.createTestingModule({
    providers: [
      GetDataSourcesUseCase,
      { provide: 'IMarketDataRepository', useValue: spies.marketData },
      { provide: DataSourceAccess, useValue: spies.access },
      { provide: EnvService, useValue: { ...env, ...envOverrides } },
    ],
  }).compile();

  return module.get(GetDataSourcesUseCase);
}

beforeEach(async () => {
  jest.resetAllMocks();
  jest.useFakeTimers().setSystemTime(new Date('2026-11-30T14:00:00Z'));
  spies.access.assertInvestor.mockResolvedValue(undefined);
  spies.marketData.findUsage.mockResolvedValue([]);
  spies.marketData.findAnswers.mockResolvedValue([]);
  setup = await build();
});

afterEach(() => jest.useRealTimers());
