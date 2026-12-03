import { Test } from '@nestjs/testing';

import {
  quoteProviders,
  quoteSpies,
} from '@investment/application/service/QuoteContext/index.mocks';
import { reviewAgendaProviders } from '@investment/application/service/ReviewAgendaSync/index.mocks';
import {
  conversionScenario,
  repositorySpies,
} from '@investment/domain/entity/mocks/investment.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { DeleteConversionUseCase } from './index';

export const spies = repositorySpies();
export { quoteSpies };

export const mocks = {
  owners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  scenario: conversionScenario,
};

export let setup: DeleteConversionUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  quoteSpies.load.mockResolvedValue(undefined);
  spies.findConversionsByAssetIds.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      DeleteConversionUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      ...quoteProviders,
      ...reviewAgendaProviders,
    ],
  }).compile();

  setup = module.get(DeleteConversionUseCase);
});
