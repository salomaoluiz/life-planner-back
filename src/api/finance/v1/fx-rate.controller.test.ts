import { PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';

import { FxRateController } from '@api/finance/v1/fx-rate.controller';
import { FxRateService } from '@api/finance/v1/fx-rate.service';
import { ValidationError } from '@shared/domain/error/ValidationError';

const serviceMock = { find: jest.fn().mockResolvedValue({ rate: '6.123400' }) };
const req = { user: { id: 'user-1' } } as never;
let setup: FxRateController;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    controllers: [FxRateController],
    providers: [{ provide: FxRateService, useValue: serviceMock }],
  }).compile();

  setup = module.get(FxRateController);
});

it('SHOULD be served at /finance/fx-rates under URI version 1', () => {
  expect(Reflect.getMetadata(PATH_METADATA, FxRateController)).toBe('finance/fx-rates');
  expect(Reflect.getMetadata(VERSION_METADATA, FxRateController)).toBe('1');
});

it('SHOULD pass the user, currency, date and the client today to the service', async () => {
  await setup.find(req, { currency: 'EUR', date: '2027-04-14', today: '2027-04-10' });

  expect(serviceMock.find).toHaveBeenCalledWith('user-1', 'EUR', '2027-04-14', '2027-04-10');
});

it.each([
  { currency: 'BRL', date: '2027-04-14' },
  { currency: 'XXX', date: '2027-04-14' },
  { currency: 'EUR', date: '14/04/2027' },
  { date: '2027-04-14' },
])('SHOULD throw ValidationError for %j', async (query) => {
  await expect(setup.find(req, query)).rejects.toThrow(ValidationError);
});
