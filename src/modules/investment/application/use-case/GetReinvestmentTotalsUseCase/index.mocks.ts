import { Test } from '@nestjs/testing';

import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';

import { GetReinvestmentTotalsUseCase } from './index';

const incomeRepositoryMock = { findReceivedIncomeGroups: jest.fn() };
const fxRatesMock = { execute: jest.fn() };
let setup: GetReinvestmentTotalsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  incomeRepositoryMock.findReceivedIncomeGroups.mockResolvedValue([]);
  fxRatesMock.execute.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetReinvestmentTotalsUseCase,
      { provide: 'IIncomeRepository', useValue: incomeRepositoryMock },
      { provide: GetFxRatesOnOrBeforeUseCase, useValue: fxRatesMock },
    ],
  }).compile();

  setup = module.get(GetReinvestmentTotalsUseCase);
});

export const mocks = { fxRates: fxRatesMock, incomeRepository: incomeRepositoryMock };
export { setup };
