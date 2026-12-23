import { Test } from '@nestjs/testing';

import { FinancingStateService } from '@finance/application/service/FinancingState';
import { buildFinancing } from '@finance/domain/entity/mocks/FinancingEntity.fixture';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetFinancingItemPanelsUseCase } from './index';

const owners: OwnerAccess[] = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const spies = {
  findFinancingById: jest.fn(),
  load: jest.fn(),
};
let setup: GetFinancingItemPanelsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  spies.findFinancingById.mockResolvedValue(buildFinancing());

  const module = await Test.createTestingModule({
    providers: [
      GetFinancingItemPanelsUseCase,
      {
        provide: 'IFinanceFinancingRepository',
        useValue: { findFinancingById: spies.findFinancingById },
      },
      { provide: FinancingStateService, useValue: { load: spies.load } },
    ],
  }).compile();

  setup = module.get(GetFinancingItemPanelsUseCase);
});

export { owners, setup, spies };
