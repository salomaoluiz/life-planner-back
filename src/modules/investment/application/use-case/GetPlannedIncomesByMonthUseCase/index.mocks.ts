import { Test } from '@nestjs/testing';

import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { GetIncomeSeriesProjectionsUseCase } from '@investment/application/use-case/GetIncomeSeriesProjectionsUseCase';

import { GetPlannedIncomesByMonthUseCase } from './index';

const incomeRepositoryMock = {
  findPendingSuggestionEstimates: jest.fn(),
  findPlannedIncomeGroups: jest.fn(),
};
const projectionsMock = { execute: jest.fn() };
const fxRatesMock = { execute: jest.fn() };
let setup: GetPlannedIncomesByMonthUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  incomeRepositoryMock.findPendingSuggestionEstimates.mockResolvedValue([]);
  incomeRepositoryMock.findPlannedIncomeGroups.mockResolvedValue([]);
  projectionsMock.execute.mockResolvedValue([]);
  fxRatesMock.execute.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetPlannedIncomesByMonthUseCase,
      { provide: 'IIncomeRepository', useValue: incomeRepositoryMock },
      { provide: GetIncomeSeriesProjectionsUseCase, useValue: projectionsMock },
      { provide: GetFxRatesOnOrBeforeUseCase, useValue: fxRatesMock },
    ],
  }).compile();

  setup = module.get(GetPlannedIncomesByMonthUseCase);
});

export const mocks = {
  fxRates: fxRatesMock,
  incomeRepository: incomeRepositoryMock,
  projections: projectionsMock,
};
export { setup };
