import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { TripHomeController } from '@api/travel/v1/trip-home.controller';
import { TripHomeService } from '@api/travel/v1/trip-home.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const service = { dismiss: jest.fn(), get: jest.fn() };
let setup: TripHomeController;

beforeEach(async () => {
  jest.clearAllMocks();
  service.get.mockResolvedValue({ cards: [], moreCount: 0, placement: null });

  const module = await Test.createTestingModule({
    controllers: [TripHomeController],
    providers: [{ provide: TripHomeService, useValue: service }],
  }).compile();

  setup = module.get(TripHomeController);
});

describe('TripHomeController (spec 154)', () => {
  it('SHOULD read the home with today and the owner ids split by comma', async () => {
    await expect(setup.get(request, { ownerIds: 'a, b', today: '2027-04-14' })).resolves.toEqual({
      cards: [],
      moreCount: 0,
      placement: null,
    });

    expect(service.get).toHaveBeenCalledWith(userId, { ownerIds: ['a', 'b'], today: '2027-04-14' });
  });

  it('SHOULD read every owner WHEN ownerIds is not sent', async () => {
    await setup.get(request, { today: '2027-04-14' });

    expect(service.get).toHaveBeenCalledWith(userId, { ownerIds: undefined, today: '2027-04-14' });
  });

  it('SHOULD refuse a missing or malformed today', async () => {
    await expect(setup.get(request, {})).rejects.toThrow(ValidationError);
    await expect(setup.get(request, { today: '14/04/2027' })).rejects.toThrow(ValidationError);
    expect(service.get).not.toHaveBeenCalled();
  });

  it('SHOULD dismiss on PUT and restore on DELETE', async () => {
    await setup.dismiss(request, id);
    await setup.restore(request, id);

    expect(service.dismiss).toHaveBeenNthCalledWith(1, userId, id, true);
    expect(service.dismiss).toHaveBeenNthCalledWith(2, userId, id, false);
  });
});
