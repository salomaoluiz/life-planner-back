import { Test } from '@nestjs/testing';

import { SourceChain } from '@investment/application/service/SourceChain';
import { repositorySpies } from '@investment/domain/entity/mocks/investment.fixture';

import { BackfillAssetSectorsUseCase } from './index';

export const spies = repositorySpies();
export const brapiSpies = { getListings: jest.fn() };
export const chainSpies = { callProvider: jest.fn() };

export let setup: BackfillAssetSectorsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  chainSpies.callProvider.mockImplementation(async (_provider, _caller, fn) => fn());

  const module = await Test.createTestingModule({
    providers: [
      BackfillAssetSectorsUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      { provide: 'IBrapiQuotes', useValue: brapiSpies },
      { provide: SourceChain, useValue: chainSpies },
    ],
  }).compile();

  setup = module.get(BackfillAssetSectorsUseCase);
});
