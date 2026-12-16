import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { TripCurrencyController } from '@api/travel/v1/trip-currency.controller';
import { TripCurrencyService } from '@api/travel/v1/trip-currency.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const accountId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const service = {
  candidates: jest.fn(),
  count: jest.fn(),
  createWallet: jest.fn(),
  deletePlan: jest.fn(),
  exchangeBack: jest.fn(),
  markWallet: jest.fn(),
  registerPurchase: jest.fn(),
  savePlan: jest.fn(),
  unmarkWallet: jest.fn(),
  view: jest.fn(),
};
const query = { today: '2026-12-16' };
let setup: TripCurrencyController;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    controllers: [TripCurrencyController],
    providers: [{ provide: TripCurrencyService, useValue: service }],
  }).compile();

  setup = module.get(TripCurrencyController);
});

describe('TripCurrencyController (spec 162 section 7)', () => {
  it('SHOULD read the view AND the candidates with the client today', async () => {
    await setup.get(request, id, query);
    await setup.candidates(request, id, query);

    expect(service.view).toHaveBeenCalledWith(userId, id, '2026-12-16');
    expect(service.candidates).toHaveBeenCalledWith(userId, id, '2026-12-16');
    await expect(setup.get(request, id, { today: 'tomorrow' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD register a purchase AND an exchange back, refusing an invalid body', async () => {
    const purchase = {
      date: '2026-12-15',
      fromAccountId: faker.string.uuid(),
      paid: 278000,
      received: 50000,
      walletAccountId: accountId,
    };

    await setup.registerPurchase(request, id, purchase, query);
    expect(service.registerPurchase).toHaveBeenCalledWith(userId, id, purchase, '2026-12-16');
    await expect(
      setup.registerPurchase(request, id, { ...purchase, paid: 0 }, query),
    ).rejects.toThrow(ValidationError);

    const exchange = {
      amountOut: 12000,
      date: '2027-05-25',
      received: 63000,
      toAccountId: faker.string.uuid(),
      walletAccountId: accountId,
    };

    await setup.exchangeBack(request, id, exchange, query);
    expect(service.exchangeBack).toHaveBeenCalledWith(userId, id, exchange, '2026-12-16');
  });

  it('SHOULD save and delete the plan', async () => {
    await setup.savePlan(request, id, { alertRate: '5.50', target: 150000 }, query);
    await setup.deletePlan(request, id);

    expect(service.savePlan).toHaveBeenCalledWith(
      userId,
      id,
      { alertRate: '5.50', target: 150000 },
      '2026-12-16',
    );
    expect(service.deletePlan).toHaveBeenCalledWith(userId, id);
    await expect(setup.savePlan(request, id, { alertRate: '0', target: 1 }, query)).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD create, mark, set the opening rate of and unmark a wallet', async () => {
    await setup.createWallet(request, id, { name: 'Dólares', owner: 'USER' }, query);
    await setup.markWallet(request, id, accountId, { openingRate: '5.40' }, query);
    await setup.unmarkWallet(request, id, accountId);

    expect(service.createWallet).toHaveBeenCalledWith(
      userId,
      id,
      { name: 'Dólares', owner: 'USER' },
      '2026-12-16',
    );
    expect(service.markWallet).toHaveBeenCalledWith(userId, id, accountId, '5.40', '2026-12-16');
    expect(service.unmarkWallet).toHaveBeenCalledWith(userId, id, accountId);
  });

  it('SHOULD answer 200 for a count of zero difference AND keep 201 otherwise', async () => {
    const response = { status: jest.fn() };
    const body = { categoryId: faker.string.uuid(), counted: 17500 };

    service.count
      .mockResolvedValueOnce({ difference: 0 })
      .mockResolvedValueOnce({ difference: 3500 });

    await expect(setup.count(request, id, accountId, body, query, response)).resolves.toEqual({
      difference: 0,
    });
    expect(response.status).toHaveBeenCalledWith(200);

    response.status.mockClear();
    await setup.count(request, id, accountId, body, query, response);
    expect(response.status).not.toHaveBeenCalled();
    expect(service.count).toHaveBeenCalledWith(userId, id, accountId, body, '2026-12-16');
  });
});
