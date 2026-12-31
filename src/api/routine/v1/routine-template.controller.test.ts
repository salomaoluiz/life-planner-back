import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ActivityAction } from '@activity/domain/enum';
import { ACTIVITY_METADATA, ActivityContext, DeferredJson } from '@api/activity/ActivityRecorder';
import { RoutineTemplateController } from '@api/routine/v1/routine-template.controller';
import { RoutineTemplateService } from '@api/routine/v1/routine-template.service';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  batchTasks: jest.fn(),
  delete: jest.fn(),
  get: jest.fn(),
  list: jest.fn(),
  saveAsTemplate: jest.fn(),
  update: jest.fn(),
};
const response = { setHeader: jest.fn() };
let controller: RoutineTemplateController;

function context(overrides: Partial<ActivityContext> = {}): ActivityContext {
  return {
    body: {},
    params: {},
    query: {},
    response: undefined,
    startedAt: new Date(),
    userId,
    ...overrides,
  };
}
function descriptor(method: keyof RoutineTemplateController) {
  return Reflect.getMetadata(ACTIVITY_METADATA, RoutineTemplateController.prototype[method]);
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutineTemplateController],
    providers: [{ provide: RoutineTemplateService, useValue: service }],
  }).compile();

  controller = module.get(RoutineTemplateController);
});

describe('RoutineTemplateController', () => {
  it('SHOULD delegate every route with the caller id', async () => {
    await controller.list(request, { locale: 'pt-BR' });
    await controller.get(request, id);
    await controller.update(request, id, { name: 'A' });
    await controller.delete(request, id);
    await controller.batchTasks(request, id, { tasks: [] });

    expect(service.list).toHaveBeenCalledWith(userId, { locale: 'pt-BR' });
    expect(service.get).toHaveBeenCalledWith(userId, id);
    expect(service.update).toHaveBeenCalledWith(userId, id, { name: 'A' });
    expect(service.delete).toHaveBeenCalledWith(userId, id);
    expect(service.batchTasks).toHaveBeenCalledWith(userId, id, { tasks: [] });
  });

  it('SHOULD return the deferred answer of save-as-template and never cache it', async () => {
    const deferred = new DeferredJson(201, { template: { id } });

    service.saveAsTemplate.mockResolvedValue(deferred);

    await expect(
      controller.saveAsTemplate(request, id, { mode: 'NEW' }, response as never),
    ).resolves.toBe(deferred);
    expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-cache');
  });

  it('SHOULD record the template activity: CREATE for a new one, UPDATE for a replace (read before)', () => {
    const save = descriptor('saveAsTemplate');
    const created = new DeferredJson(201, { template: { id: 'new' } });

    expect(save.entryAction(context({ body: { mode: 'NEW' } }))).toBe(ActivityAction.CREATE);
    expect(save.entryAction(context({ body: { mode: 'REPLACE' } }))).toBe(ActivityAction.UPDATE);
    expect(save.idFrom(context({ body: { mode: 'NEW' } }))).toBeUndefined();
    expect(save.idFrom(context({ body: { mode: 'REPLACE', templateId: 't-1' } }))).toBe('t-1');
    expect(save.idFrom(context({ response: created }))).toBe('new');
  });

  it('SHOULD give no template id WHEN the deferred answer has no template or the body is missing', () => {
    const save = descriptor('saveAsTemplate');

    expect(save.idFrom(context({ response: new DeferredJson(201, {}) }))).toBeUndefined();
    expect(save.idFrom(context({ body: undefined }))).toBeUndefined();
    expect(save.entryAction(context({ body: undefined }))).toBe(ActivityAction.CREATE);
  });

  it('SHOULD record the batch as a group of the routine tasks keyed by the routine id', () => {
    const batch = descriptor('batchTasks');

    expect(batch.group(context({ params: { id: 'r-1' } }))).toEqual({
      id: 'r-1',
      kind: 'ROUTINE_TASKS',
    });
    expect(batch.idFrom(context({ response: { items: [{ id: 'k-1' }] } }))).toBe('k-1');
  });

  it('SHOULD record the rename and the delete of a template by the path id', () => {
    expect(descriptor('update').idFrom(context({ params: { id: 't-1' } }))).toBe('t-1');
    expect(descriptor('delete').action).toBe(ActivityAction.DELETE);
  });
});
