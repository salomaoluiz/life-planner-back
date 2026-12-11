import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ChecklistTemplateController } from '@api/travel/v1/checklist-template.controller';
import { ChecklistService } from '@api/travel/v1/checklist.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  createTemplate: jest.fn(),
  deleteTemplate: jest.fn(),
  getTemplate: jest.fn(),
  listTemplates: jest.fn(),
  updateTemplate: jest.fn(),
};

let setup: ChecklistTemplateController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [ChecklistTemplateController],
    providers: [{ provide: ChecklistService, useValue: service }],
  }).compile();

  setup = module.get(ChecklistTemplateController);
});

describe('ChecklistTemplateController', () => {
  it('SHOULD list the templates in the language of the query AND refuse an unknown one', async () => {
    expect(await setup.list(request, { locale: 'pt-BR' })).toBe(result);
    await setup.list(request, {});

    expect(service.listTemplates).toHaveBeenNthCalledWith(1, userId, 'pt-BR');
    expect(service.listTemplates).toHaveBeenNthCalledWith(2, userId, undefined);
    await expect(setup.list(request, { locale: 'fr' })).rejects.toThrow(ValidationError);
  });
  it('SHOULD read, create, update AND delete a template', async () => {
    const body = { name: 'Europe' };

    await setup.get(request, id);
    await setup.create(request, body);
    await setup.update(request, id, body);
    await setup.delete(request, id);

    expect(service.getTemplate).toHaveBeenCalledWith(userId, id);
    expect(service.createTemplate).toHaveBeenCalledWith(userId, body);
    expect(service.updateTemplate).toHaveBeenCalledWith(userId, id, body);
    expect(service.deleteTemplate).toHaveBeenCalledWith(userId, id);
  });
});
