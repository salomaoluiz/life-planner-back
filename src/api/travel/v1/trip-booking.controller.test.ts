import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { TripBookingController } from '@api/travel/v1/trip-booking.controller';
import { TripBookingService } from '@api/travel/v1/trip-booking.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  candidates: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  getOne: jest.fn(),
  link: jest.fn(),
  list: jest.fn(),
  unlink: jest.fn(),
  update: jest.fn(),
};

let setup: TripBookingController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [TripBookingController],
    providers: [{ provide: TripBookingService, useValue: service }],
  }).compile();

  setup = module.get(TripBookingController);
});

describe('TripBookingController', () => {
  it('SHOULD list with the validated filters AND read one booking', async () => {
    expect(
      await setup.list(request, id, { kind: 'FLIGHT', summary: 'true', today: '2027-04-12' }),
    ).toBe(result);
    await setup.getOne(request, id);

    expect(service.list).toHaveBeenCalledWith(userId, id, {
      kind: 'FLIGHT',
      summary: true,
      today: '2027-04-12',
    });
    expect(service.getOne).toHaveBeenCalledWith(userId, id);
    await expect(setup.list(request, id, { kind: 'BOAT' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD pass the writes to the service', async () => {
    const body = { kind: 'LODGING', title: 'Hotel' };

    await setup.create(request, id, body);
    await setup.update(request, id, { title: 'x' });
    await setup.delete(request, id);

    expect(service.create).toHaveBeenCalledWith(userId, id, body);
    expect(service.update).toHaveBeenCalledWith(userId, id, { title: 'x' });
    expect(service.delete).toHaveBeenCalledWith(userId, id);
  });

  it('SHOULD validate the link bodies, the candidates query AND the group type', async () => {
    await setup.link(request, id, { items: [{ groupId: 'g1', groupType: 'SINGLE' }] });
    await setup.linkCandidates(request, id, { q: 'hotel' });
    await setup.unlink(request, id, 'SPLIT', 'g1');

    expect(service.link).toHaveBeenCalledWith(userId, id, [{ groupId: 'g1', groupType: 'SINGLE' }]);
    expect(service.candidates).toHaveBeenCalledWith(userId, id, { q: 'hotel', source: 'ALL' });
    expect(service.unlink).toHaveBeenCalledWith(userId, id, 'SPLIT', 'g1');
    await expect(setup.link(request, id, { items: [] })).rejects.toThrow(ValidationError);
    await expect(setup.unlink(request, id, 'NOPE', 'g1')).rejects.toThrow(ValidationError);
  });
});
