import { Test } from '@nestjs/testing';

import { DataSourceService } from '@api/investment/v1/data-source.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetDataSourcesUseCase } from '@investment/application/use-case/GetDataSourcesUseCase';
import { TestDataSourceUseCase } from '@investment/application/use-case/TestDataSourceUseCase';

const spies = {
  families: jest.fn(),
  get: jest.fn(),
  test: jest.fn(),
};

let setup: DataSourceService;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'family-1' }]);

  const module = await Test.createTestingModule({
    providers: [
      DataSourceService,
      { provide: GetDataSourcesUseCase, useValue: { execute: spies.get } },
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
      { provide: TestDataSourceUseCase, useValue: { execute: spies.test } },
    ],
  }).compile();

  setup = module.get(DataSourceService);
});

export { setup, spies };
