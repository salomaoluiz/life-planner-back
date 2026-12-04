import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { AnalysisController } from '@api/investment/v1/analysis.controller';
import { AnalysisService } from '@api/investment/v1/analysis.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const ownerId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  copy: jest.fn(),
  create: jest.fn(),
  getAnalysis: jest.fn(),
  getForm: jest.fn(),
  getGroups: jest.fn(),
  getHistory: jest.fn(),
  getTemplate: jest.fn(),
  importTemplate: jest.fn(),
  reorder: jest.fn(),
  setAssetGroups: jest.fn(),
  update: jest.fn(),
};

let setup: AnalysisController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [AnalysisController],
    providers: [{ provide: AnalysisService, useValue: service }],
  }).compile();

  setup = module.get(AnalysisController);
});

describe('AnalysisController', () => {
  it('SHOULD list the groups with the validated query AND refuse a missing owner', async () => {
    expect(await setup.getGroups(request, { includeArchived: 'true', ownerId })).toBe(result);
    expect(service.getGroups).toHaveBeenCalledWith(userId, ownerId, true);

    await setup.getGroups(request, { ownerId });

    expect(service.getGroups).toHaveBeenLastCalledWith(userId, ownerId, false);
    await expect(setup.getGroups(request, {})).rejects.toThrow(ValidationError);
  });

  it('SHOULD pass the bodies of the group writes to the service', async () => {
    const body = { name: 'Brick' };

    await setup.create(request, body);
    await setup.update(request, id, body);
    await setup.reorder(request, body);
    await setup.importTemplate(request, body);
    await setup.copy(request, body);
    await setup.setAssetGroups(request, id, body);

    expect(service.create).toHaveBeenCalledWith(userId, body);
    expect(service.update).toHaveBeenCalledWith(userId, id, body);
    expect(service.reorder).toHaveBeenCalledWith(userId, body);
    expect(service.importTemplate).toHaveBeenCalledWith(userId, body);
    expect(service.copy).toHaveBeenCalledWith(userId, body);
    expect(service.setAssetGroups).toHaveBeenCalledWith(userId, id, body);
  });

  it('SHOULD read the template in the locale AND refuse an unknown one', async () => {
    await setup.getTemplate({ locale: 'pt-BR' });
    expect(service.getTemplate).toHaveBeenCalledWith('pt-BR');

    await setup.getTemplate({});
    expect(service.getTemplate).toHaveBeenLastCalledWith('en-US');
    await expect(setup.getTemplate({ locale: 'fr' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read the analysis, the form AND the history with the filters', async () => {
    await setup.getAnalysis(request, id);
    await setup.getForm(request, id);
    await setup.getHistory(request, id, { changedOnly: 'true', groupId: ownerId });

    expect(service.getAnalysis).toHaveBeenCalledWith(userId, id);
    expect(service.getForm).toHaveBeenCalledWith(userId, id);
    expect(service.getHistory).toHaveBeenCalledWith(userId, id, {
      changedOnly: true,
      cursor: undefined,
      groupId: ownerId,
    });
    await expect(setup.getHistory(request, id, { groupId: 'nope' })).rejects.toThrow(
      ValidationError,
    );
  });
});
