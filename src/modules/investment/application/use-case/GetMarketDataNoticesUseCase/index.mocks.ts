import { Test } from '@nestjs/testing';

import { EnvService } from '@shared/infra/env/env.service';

import { GetMarketDataNoticesUseCase } from './index';

export const spies = {
  investments: { findAssetsByOwners: jest.fn() },
  marketData: { findCloseOutcomes: jest.fn(), findUsage: jest.fn() },
};

export const mocks = {
  assets: [
    { owner: 'USER', ownerId: 'user-1', ticker: 'PETR4' },
    { owner: 'USER', ownerId: 'user-1', ticker: 'VALE3' },
    { owner: 'FAMILY', ownerId: 'family-1', ticker: null },
  ],
  owners: [{ owner: 'USER', ownerId: 'user-1' }],
  usage: (calls: number) => [
    {
      calls,
      circuitOpenUntil: null,
      consecutiveFailures: 0,
      lastError: null,
      lastErrorAt: null,
      lastSuccessAt: null,
      month: '2026-11',
      provider: 'BRAPI',
    },
  ],
};

export let setup: GetMarketDataNoticesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.investments.findAssetsByOwners.mockResolvedValue(mocks.assets);
  spies.marketData.findUsage.mockResolvedValue([]);
  spies.marketData.findCloseOutcomes.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetMarketDataNoticesUseCase,
      { provide: 'IInvestmentRepository', useValue: spies.investments },
      { provide: 'IMarketDataRepository', useValue: spies.marketData },
      { provide: EnvService, useValue: { brapiJobSharePercent: 85, brapiMonthlyLimit: 1000 } },
    ],
  }).compile();

  setup = module.get(GetMarketDataNoticesUseCase);
});
