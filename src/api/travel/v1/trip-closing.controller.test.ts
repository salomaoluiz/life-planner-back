import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { TripClosingController } from '@api/travel/v1/trip-closing.controller';
import { TripClosingService } from '@api/travel/v1/trip-closing.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const accountId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const service = {
  group: jest.fn(),
  setLeftoverKept: jest.fn(),
  setPreference: jest.fn(),
  view: jest.fn(),
};
const query = { today: '2027-03-10' };
let setup: TripClosingController;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    controllers: [TripClosingController],
    providers: [{ provide: TripClosingService, useValue: service }],
  }).compile();

  setup = module.get(TripClosingController);
});

describe('TripClosingController (spec 163)', () => {
  it('SHOULD read the view AND a group with the client today', async () => {
    await setup.get(request, id, query);
    await setup.group(request, id, 'CARD:c:2027-03', query);

    expect(service.view).toHaveBeenCalledWith(userId, id, '2027-03-10');
    expect(service.group).toHaveBeenCalledWith(userId, id, 'CARD:c:2027-03', '2027-03-10');
    await expect(setup.get(request, id, { today: 'x' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD keep AND bring back a leftover', async () => {
    await setup.keep(request, id, accountId, query);
    await setup.clearKept(request, id, accountId, query);

    expect(service.setLeftoverKept).toHaveBeenNthCalledWith(
      1,
      userId,
      id,
      accountId,
      true,
      '2027-03-10',
    );
    expect(service.setLeftoverKept).toHaveBeenNthCalledWith(
      2,
      userId,
      id,
      accountId,
      false,
      '2027-03-10',
    );
  });

  it('SHOULD store the IOF AND refuse one above 20%', async () => {
    expect(await setup.setPreference(request, { iofBp: 438 })).toEqual({ iofBp: 438 });
    expect(service.setPreference).toHaveBeenCalledWith(userId, 438);
    await expect(setup.setPreference(request, { iofBp: 2500 })).rejects.toThrow(ValidationError);
  });
});

describe('TripClosingController without the client today', () => {
  it('SHOULD let the service pick the day for every read and write', async () => {
    await setup.get(request, id, {});
    await setup.group(request, id, 'k', {});
    await setup.keep(request, id, accountId, {});
    await setup.clearKept(request, id, accountId, {});

    expect(service.view).toHaveBeenCalledWith(userId, id, undefined);
    expect(service.group).toHaveBeenCalledWith(userId, id, 'k', undefined);
    expect(service.setLeftoverKept).toHaveBeenCalledTimes(2);
  });
});
