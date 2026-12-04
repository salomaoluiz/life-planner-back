import { Test } from '@nestjs/testing';

import { FxRateService } from '@api/finance/v1/fx-rate.service';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';

const useCaseMock = { execute: jest.fn() };
let setup: FxRateService;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [FxRateService, { provide: GetFxRateForDateUseCase, useValue: useCaseMock }],
  }).compile();

  setup = module.get(FxRateService);
});

it('SHOULD forward the request and return the ISO quotedAt', async () => {
  useCaseMock.execute.mockResolvedValue({
    currency: 'EUR',
    date: '2027-04-14',
    quotedAt: new Date('2027-04-14T15:00:00.000Z'),
    rate: '6.123400',
    source: 'AWESOMEAPI',
  });

  const result = await setup.find('user-1', 'EUR', '2027-04-14', '2027-04-14');

  expect(useCaseMock.execute).toHaveBeenCalledWith({
    currency: 'EUR',
    date: '2027-04-14',
    today: '2027-04-14',
    userId: 'user-1',
  });
  expect(result).toEqual({
    currency: 'EUR',
    date: '2027-04-14',
    quotedAt: '2027-04-14T15:00:00.000Z',
    rate: '6.123400',
    source: 'AWESOMEAPI',
  });
});
