import { Test } from '@nestjs/testing';

import { allocationRepositorySpies } from '@investment/domain/entity/mocks/allocation.fixture';

import { SetContributionSettingsUseCase } from './index';

export const spies = allocationRepositorySpies();

export let setup: SetContributionSettingsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      SetContributionSettingsUseCase,
      { provide: 'IAllocationRepository', useValue: spies },
    ],
  }).compile();

  setup = module.get(SetContributionSettingsUseCase);
});
