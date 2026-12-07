import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { PlaceController } from '@api/travel/v1/place.controller';
import { PlaceService } from '@api/travel/v1/place.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const ownerId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  clearVisit: jest.fn(),
  createCategory: jest.fn(),
  createPlace: jest.fn(),
  deleteCategory: jest.fn(),
  deletePlace: jest.fn(),
  listCategories: jest.fn(),
  listPlaces: jest.fn(),
  listVisited: jest.fn(),
  setVisit: jest.fn(),
  updateCategory: jest.fn(),
  updatePlace: jest.fn(),
};

let setup: PlaceController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [PlaceController],
    providers: [{ provide: PlaceService, useValue: service }],
  }).compile();

  setup = module.get(PlaceController);
});

describe('PlaceController', () => {
  it('SHOULD list the places of a trip with the summary flag and the day of the caller', async () => {
    expect(await setup.listPlaces(request, id, { summary: 'true', today: '2027-04-12' })).toBe(
      result,
    );
    await setup.listPlaces(request, id, {});

    expect(service.listPlaces).toHaveBeenNthCalledWith(1, userId, id, true, '2027-04-12');
    expect(service.listPlaces).toHaveBeenNthCalledWith(2, userId, id, false, undefined);
    await expect(setup.listPlaces(request, id, { summary: 'maybe' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD pass the bodies AND the language of the place writes to the service', async () => {
    const body = { name: 'Livraria Lello' };

    await setup.createPlace(request, id, body, 'pt-BR');
    await setup.updatePlace(request, id, body, undefined);
    await setup.deletePlace(request, id);
    await setup.setVisit(request, id, { visitedOn: '2027-04-14' });
    await setup.clearVisit(request, id);

    expect(service.createPlace).toHaveBeenCalledWith(userId, id, body, 'pt-BR');
    expect(service.updatePlace).toHaveBeenCalledWith(userId, id, body, undefined);
    expect(service.deletePlace).toHaveBeenCalledWith(userId, id);
    expect(service.setVisit).toHaveBeenCalledWith(userId, id, { visitedOn: '2027-04-14' });
    expect(service.clearVisit).toHaveBeenCalledWith(userId, id);
  });

  it('SHOULD validate the query of the visited places', async () => {
    await setup.listVisited(request, {
      categoryKey: 'comida',
      minRating: '4',
      q: 'lello',
      recommended: 'true',
    });

    expect(service.listVisited).toHaveBeenCalledWith(userId, {
      categoryKey: 'comida',
      minRating: 4,
      q: 'lello',
      recommended: true,
    });
    await expect(setup.listVisited(request, { minRating: '9' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read the categories of an owner AND refuse a query without one', async () => {
    await setup.listCategories(request, { ownerId, ownerType: 'FAMILY' }, 'en-US');

    expect(service.listCategories).toHaveBeenCalledWith(
      userId,
      { ownerId, ownerType: 'FAMILY' },
      'en-US',
    );
    await expect(setup.listCategories(request, {}, undefined)).rejects.toThrow(ValidationError);
  });

  it('SHOULD pass the category writes to the service', async () => {
    const body = { color: '#E8590C', icon: 'food', name: 'Wine bars' };

    await setup.createCategory(request, { ...body, ownerId, ownerType: 'USER' });
    await setup.updateCategory(request, id, { archived: true });
    await setup.deleteCategory(request, id);

    expect(service.createCategory).toHaveBeenCalledWith(userId, {
      ...body,
      ownerId,
      ownerType: 'USER',
    });
    expect(service.updateCategory).toHaveBeenCalledWith(userId, id, { archived: true });
    expect(service.deleteCategory).toHaveBeenCalledWith(userId, id);
  });
});
