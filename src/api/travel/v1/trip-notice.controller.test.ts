import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { TripNoticeController } from '@api/travel/v1/trip-notice.controller';
import { TripNoticeService } from '@api/travel/v1/trip-notice.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const service = { get: jest.fn(), set: jest.fn() };
const body = { muted: false, timeZone: 'America/Sao_Paulo', types: {}, upcoming: [] };
let setup: TripNoticeController;

beforeEach(async () => {
  jest.clearAllMocks();
  service.get.mockResolvedValue(body);
  service.set.mockResolvedValue(body);

  const module = await Test.createTestingModule({
    controllers: [TripNoticeController],
    providers: [{ provide: TripNoticeService, useValue: service }],
  }).compile();

  setup = module.get(TripNoticeController);
});

describe('TripNoticeController (spec 157 section 7)', () => {
  it('SHOULD read the notices of the trip for the caller', async () => {
    await expect(setup.get(request, id)).resolves.toEqual(body);
    expect(service.get).toHaveBeenCalledWith(userId, id);
  });

  it('SHOULD set the mute of the caller', async () => {
    await expect(setup.set(request, id, { muted: true })).resolves.toEqual(body);
    expect(service.set).toHaveBeenCalledWith(userId, id, true);
  });

  it('SHOULD refuse a body without a boolean mute or with extra fields', async () => {
    await expect(setup.set(request, id, {})).rejects.toThrow(ValidationError);
    await expect(setup.set(request, id, { muted: 'yes' })).rejects.toThrow(ValidationError);
    await expect(setup.set(request, id, { extra: 1, muted: true })).rejects.toThrow(
      ValidationError,
    );
    expect(service.set).not.toHaveBeenCalled();
  });
});
