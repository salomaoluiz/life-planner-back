import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ChecklistController } from '@api/travel/v1/checklist.controller';
import { ChecklistService } from '@api/travel/v1/checklist.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  apply: jest.fn(),
  clearDone: jest.fn(),
  createItems: jest.fn(),
  deleteItem: jest.fn(),
  get: jest.fn(),
  saveAsTemplate: jest.fn(),
  setDone: jest.fn(),
  updateItem: jest.fn(),
};

let setup: ChecklistController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [ChecklistController],
    providers: [{ provide: ChecklistService, useValue: service }],
  }).compile();

  setup = module.get(ChecklistController);
});

describe('ChecklistController', () => {
  it('SHOULD read the checklist with the day of the caller AND the summary flag', async () => {
    expect(await setup.get(request, id, { summary: 'true', today: '2026-12-08' })).toBe(result);

    expect(service.get).toHaveBeenCalledWith(userId, id, { summary: true, today: '2026-12-08' });
  });
  it('SHOULD refuse a read without today or with a bad day (400)', async () => {
    await expect(setup.get(request, id, {})).rejects.toThrow(ValidationError);
    await expect(setup.get(request, id, { today: '08/12/2026' })).rejects.toThrow(ValidationError);
  });
  it('SHOULD pass the bodies of the item writes to the service', async () => {
    const body = { title: 'Passport' };

    await setup.createItems(request, id, body);
    await setup.updateItem(request, id, body);
    await setup.apply(request, id, { locale: 'pt-BR', templates: [{ preset: 'DOMESTIC' }] });
    await setup.saveAsTemplate(request, id, { name: 'x' });

    expect(service.createItems).toHaveBeenCalledWith(userId, id, body);
    expect(service.updateItem).toHaveBeenCalledWith(userId, id, body);
    expect(service.apply).toHaveBeenCalledWith(userId, id, {
      locale: 'pt-BR',
      templates: [{ preset: 'DOMESTIC' }],
    });
    expect(service.saveAsTemplate).toHaveBeenCalledWith(userId, id, { name: 'x' });
  });
  it('SHOULD tick, untick AND delete an item', async () => {
    await setup.setDone(request, id);
    await setup.clearDone(request, id);
    await setup.deleteItem(request, id);

    expect(service.setDone).toHaveBeenCalledWith(userId, id);
    expect(service.clearDone).toHaveBeenCalledWith(userId, id);
    expect(service.deleteItem).toHaveBeenCalledWith(userId, id);
  });
});
