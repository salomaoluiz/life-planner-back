import { Test } from '@nestjs/testing';

import {
  routineRepositorySpies,
  routineStockRepositorySpies,
} from '@routine/domain/entity/mocks/routine.fixture';

import { RelinkStockItemsUseCase } from './index';

export const spies = routineRepositorySpies();
export const stockSpies = routineStockRepositorySpies();

export let setup: RelinkStockItemsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  Object.assign(spies, routineRepositorySpies());
  Object.assign(stockSpies, routineStockRepositorySpies());

  const module = await Test.createTestingModule({
    providers: [
      RelinkStockItemsUseCase,
      { provide: 'IRoutineRepository', useValue: spies },
      { provide: 'IRoutineStockRepository', useValue: stockSpies },
    ],
  }).compile();

  setup = module.get(RelinkStockItemsUseCase);
});
