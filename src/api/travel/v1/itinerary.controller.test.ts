import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ItineraryController } from '@api/travel/v1/itinerary.controller';
import { ItineraryService } from '@api/travel/v1/itinerary.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  createItem: jest.fn(),
  deleteItem: jest.fn(),
  getItinerary: jest.fn(),
  reorderDay: jest.fn(),
  setDay: jest.fn(),
  updateItem: jest.fn(),
};

let setup: ItineraryController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [ItineraryController],
    providers: [{ provide: ItineraryService, useValue: service }],
  }).compile();

  setup = module.get(ItineraryController);
});

describe('ItineraryController', () => {
  it('SHOULD read the itinerary with the summary flag and the day of the caller', async () => {
    expect(await setup.getItinerary(request, id, { summary: 'true', today: '2027-04-12' })).toBe(
      result,
    );
    await setup.getItinerary(request, id, {});

    expect(service.getItinerary).toHaveBeenNthCalledWith(1, userId, id, true, '2027-04-12');
    expect(service.getItinerary).toHaveBeenNthCalledWith(2, userId, id, false, undefined);
    await expect(setup.getItinerary(request, id, { summary: 'maybe' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD pass the item and day writes to the service', async () => {
    const body = { day: '2027-04-14', kind: 'NOTE', title: 'Check-out' };

    await setup.createItem(request, id, body);
    await setup.updateItem(request, id, { day: '2027-04-15' });
    await setup.deleteItem(request, id);
    await setup.reorderDay(request, id, '2027-04-14', { itemIds: [id] });
    await setup.setDay(request, id, '2027-04-14', { destinationId: null, title: 'Arrival' });

    expect(service.createItem).toHaveBeenCalledWith(userId, id, body);
    expect(service.updateItem).toHaveBeenCalledWith(userId, id, { day: '2027-04-15' });
    expect(service.deleteItem).toHaveBeenCalledWith(userId, id);
    expect(service.reorderDay).toHaveBeenCalledWith(userId, id, '2027-04-14', { itemIds: [id] });
    expect(service.setDay).toHaveBeenCalledWith(userId, id, '2027-04-14', {
      destinationId: null,
      title: 'Arrival',
    });
  });
});
