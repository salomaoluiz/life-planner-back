import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { AllocationController } from '@api/investment/v1/allocation.controller';
import { AllocationService } from '@api/investment/v1/allocation.service';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const mocks = {
  ownerId: faker.string.uuid(),
  request: { user: { id: userId } } as JwtPayload & Request,
  result: { classes: [] },
  service: {
    get: jest.fn(),
    setSettings: jest.fn(),
    setTargets: jest.fn(),
    simulate: jest.fn(),
  },
  userId,
};

let setup: AllocationController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(mocks.service).forEach((spy) => spy.mockResolvedValue(mocks.result));

  const module = await Test.createTestingModule({
    controllers: [AllocationController],
    providers: [{ provide: AllocationService, useValue: mocks.service }],
  }).compile();

  setup = module.get(AllocationController);
});

export { mocks, setup };
