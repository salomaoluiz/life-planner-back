import { Test } from '@nestjs/testing';

import { analysisGroupProviders } from '@investment/application/service/AnalysisGroupSync/index.mocks';
import { quoteProviders } from '@investment/application/service/QuoteContext/index.mocks';
import { reviewAgendaProviders } from '@investment/application/service/ReviewAgendaSync/index.mocks';
import {
  assetFixture,
  operationFixture,
  repositorySpies,
} from '@investment/domain/entity/mocks/investment.fixture';

import { UpdateAssetUseCase } from './index';

export const spies = repositorySpies();

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const asset = assetFixture({ ownerId: 'user-1' });

export const mocks = {
  asset,
  detail: { ...asset, operations: [], valuations: [] },
  detailWithOperation: {
    ...asset,
    operations: [operationFixture({ assetId: asset.id })],
    valuations: [],
  },
  owners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
};

export let setup: UpdateAssetUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.findConversionsByAssetIds.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      UpdateAssetUseCase,
      { provide: 'IInvestmentRepository', useValue: spies },
      ...quoteProviders,
      ...reviewAgendaProviders,
      ...analysisGroupProviders,
    ],
  }).compile();

  setup = module.get(UpdateAssetUseCase);
});
