import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { DataSourceController } from '@api/investment/v1/data-source.controller';
import { DataSourceService } from '@api/investment/v1/data-source.service';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const mocks = {
  request: { user: { id: userId } } as JwtPayload & Request,
  result: { ok: true },
  service: { get: jest.fn(), test: jest.fn() },
  userId,
};

let setup: DataSourceController;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.service.get.mockResolvedValue(mocks.result);
  mocks.service.test.mockResolvedValue(mocks.result);

  const module = await Test.createTestingModule({
    controllers: [DataSourceController],
    providers: [{ provide: DataSourceService, useValue: mocks.service }],
  }).compile();

  setup = module.get(DataSourceController);
});

export { mocks, setup };
