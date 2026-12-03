import { Test } from '@nestjs/testing';

import { AllocationService } from '@api/investment/v1/allocation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAllocationUseCase } from '@investment/application/use-case/GetAllocationUseCase';
import { SetAllocationTargetsUseCase } from '@investment/application/use-case/SetAllocationTargetsUseCase';
import { SetContributionSettingsUseCase } from '@investment/application/use-case/SetContributionSettingsUseCase';
import { SimulateContributionUseCase } from '@investment/application/use-case/SimulateContributionUseCase';

const spies = {
  families: jest.fn(),
  get: jest.fn(),
  setSettings: jest.fn(),
  setTargets: jest.fn(),
  simulate: jest.fn(),
};

let setup: AllocationService;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'family-1' }]);

  const module = await Test.createTestingModule({
    providers: [
      AllocationService,
      { provide: GetAllocationUseCase, useValue: { execute: spies.get } },
      { provide: SetAllocationTargetsUseCase, useValue: { execute: spies.setTargets } },
      { provide: SetContributionSettingsUseCase, useValue: { execute: spies.setSettings } },
      { provide: SimulateContributionUseCase, useValue: { execute: spies.simulate } },
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
    ],
  }).compile();

  setup = module.get(AllocationService);
});

export { setup, spies };
