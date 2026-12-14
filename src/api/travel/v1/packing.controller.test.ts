import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { PackingController } from '@api/travel/v1/packing.controller';
import { PackingService } from '@api/travel/v1/packing.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  apply: jest.fn(),
  clearPacked: jest.fn(),
  createItems: jest.fn(),
  deleteItem: jest.fn(),
  get: jest.fn(),
  renameCategory: jest.fn(),
  saveAsTemplate: jest.fn(),
  setPacked: jest.fn(),
  unpack: jest.fn(),
  updateItem: jest.fn(),
};

let setup: PackingController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [PackingController],
    providers: [{ provide: PackingService, useValue: service }],
  }).compile();

  setup = module.get(PackingController);
});

describe('PackingController', () => {
  it('SHOULD read the list AND the summary flag, refusing a bad flag (400)', async () => {
    expect(await setup.get(request, id, { summary: 'true' })).toBe(result);
    await setup.get(request, id, {});

    expect(service.get).toHaveBeenNthCalledWith(1, userId, id, true);
    expect(service.get).toHaveBeenNthCalledWith(2, userId, id, undefined);
    await expect(setup.get(request, id, { summary: 'yes' })).rejects.toThrow(ValidationError);
  });
  it('SHOULD pass the bodies of the writes to the service', async () => {
    const body = { name: 'Socks' };

    await setup.createItems(request, id, body);
    await setup.updateItem(request, id, body);
    await setup.apply(request, id, { locale: 'pt-BR', templates: [{ preset: 'BASIC' }] });
    await setup.saveAsTemplate(request, id, { name: 'x' });
    await setup.unpack(request, id, { scope: 'ALL' });
    await setup.renameCategory(request, id, { from: 'a', to: 'b' });

    expect(service.createItems).toHaveBeenCalledWith(userId, id, body);
    expect(service.updateItem).toHaveBeenCalledWith(userId, id, body);
    expect(service.apply).toHaveBeenCalledWith(userId, id, {
      locale: 'pt-BR',
      templates: [{ preset: 'BASIC' }],
    });
    expect(service.saveAsTemplate).toHaveBeenCalledWith(userId, id, { name: 'x' });
    expect(service.unpack).toHaveBeenCalledWith(userId, id, { scope: 'ALL' });
    expect(service.renameCategory).toHaveBeenCalledWith(userId, id, { from: 'a', to: 'b' });
  });
  it('SHOULD tick, untick AND delete an item', async () => {
    await setup.setPacked(request, id);
    await setup.clearPacked(request, id);
    await setup.deleteItem(request, id);

    expect(service.setPacked).toHaveBeenCalledWith(userId, id);
    expect(service.clearPacked).toHaveBeenCalledWith(userId, id);
    expect(service.deleteItem).toHaveBeenCalledWith(userId, id);
  });
});
