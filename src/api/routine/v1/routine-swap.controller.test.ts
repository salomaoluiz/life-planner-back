import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { ACTIVITY_METADATA, ActivityDescriptor } from '@api/activity/ActivityRecorder';
import { RoutineSwapController } from '@api/routine/v1/routine-swap.controller';
import { RoutineTaskController } from '@api/routine/v1/routine-task.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const taskId = faker.string.uuid();
const familyId = faker.string.uuid();
const other = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  acceptSwapRequest: jest.fn(),
  cancelSwapRequest: jest.fn(),
  createSwapRequest: jest.fn(),
  refuseSwapRequest: jest.fn(),
  setOwner: jest.fn(),
  swapOptions: jest.fn(),
  swapRequests: jest.fn(),
  taskTurns: jest.fn(),
};
let swaps: RoutineSwapController;
let tasks: RoutineTaskController;

function context(overrides: Record<string, unknown> = {}) {
  return {
    body: {},
    params: { dueDate: '2026-12-25', id, taskId },
    query: {},
    response: undefined,
    startedAt: new Date(),
    userId,
    ...overrides,
  };
}
function descriptor(target: object, method: string): ActivityDescriptor {
  return Reflect.getMetadata(ACTIVITY_METADATA, (target as Record<string, object>)[method]);
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutineSwapController, RoutineTaskController],
    providers: [{ provide: RoutineService, useValue: service }],
  }).compile();

  swaps = module.get(RoutineSwapController);
  tasks = module.get(RoutineTaskController);
});

describe('RoutineSwapController', () => {
  it('SHOULD create with the validated strict body AND refuse unknown keys, a bad uuid or date', async () => {
    const body = { dueDate: '2026-12-25', kind: 'PASS', targetUserId: other, taskId };

    expect(await swaps.create(request, body)).toBe(result);
    expect(service.createSwapRequest).toHaveBeenCalledWith(userId, body);

    await expect(swaps.create(request, { ...body, extra: 1 })).rejects.toThrow(ValidationError);
    await expect(swaps.create(request, { ...body, taskId: 'nope' })).rejects.toThrow(
      ValidationError,
    );
    await expect(swaps.create(request, { ...body, dueDate: '25/12' })).rejects.toThrow(
      ValidationError,
    );
    await expect(swaps.create(request, { ...body, kind: 'TRADE' })).rejects.toThrow(
      ValidationError,
    );
    await expect(swaps.create(request, { ...body, swapTaskId: 'nope' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD pass accept, refuse and cancel to the service with the caller', async () => {
    await swaps.accept(request, id);
    await swaps.refuse(request, id);
    await swaps.cancel(request, id);

    expect(service.acceptSwapRequest).toHaveBeenCalledWith(userId, id);
    expect(service.refuseSwapRequest).toHaveBeenCalledWith(userId, id);
    expect(service.cancelSwapRequest).toHaveBeenCalledWith(userId, id);
  });

  it('SHOULD list with the validated query AND read the options of a member', async () => {
    await swaps.list(request, {});
    await swaps.list(request, { familyId });
    await swaps.options(request, { familyId, userId: other });

    expect(service.swapRequests).toHaveBeenNthCalledWith(1, userId, {});
    expect(service.swapRequests).toHaveBeenNthCalledWith(2, userId, { familyId });
    expect(service.swapOptions).toHaveBeenCalledWith(userId, { familyId, userId: other });
    await expect(swaps.list(request, { familyId: 'nope' })).rejects.toThrow(ValidationError);
    await expect(swaps.options(request, { familyId })).rejects.toThrow(ValidationError);
  });

  it('SHOULD answer the right status codes (201 on create, 200 on the others)', () => {
    expect(Reflect.getMetadata('__httpCode__', RoutineSwapController.prototype.create)).toBe(201);

    for (const method of ['accept', 'refuse', 'cancel'] as const) {
      expect(Reflect.getMetadata('__httpCode__', RoutineSwapController.prototype[method])).toBe(
        200,
      );
    }
  });

  it('SHOULD register static paths under routines, listed before the dynamic routine id', () => {
    expect(Reflect.getMetadata('path', RoutineSwapController)).toBe('routines');
    expect(Reflect.getMetadata('path', RoutineSwapController.prototype.list)).toBe('swap-requests');
    expect(Reflect.getMetadata('path', RoutineSwapController.prototype.options)).toBe(
      'swap-options',
    );
    expect(Reflect.getMetadata('path', RoutineSwapController.prototype.create)).toBe(
      'swap-requests',
    );
    expect(Reflect.getMetadata('path', RoutineSwapController.prototype.accept)).toBe(
      'swap-requests/:id/accept',
    );
  });

  it('SHOULD record the create as ROUTINE_SWAP_REQUEST CREATE with the id of the response', () => {
    const create = descriptor(RoutineSwapController.prototype, 'create');

    expect(create).toMatchObject({
      action: ActivityAction.CREATE,
      entityType: ActivityEntityType.ROUTINE_SWAP_REQUEST,
    });
    expect(create.idFrom?.(context({ response: { item: { id: 'new-id' } } }), null)).toBe('new-id');
  });

  it.each(['accept', 'cancel', 'refuse'] as const)(
    'SHOULD record %s as an UPDATE of the request in the path',
    (method) => {
      const recorded = descriptor(RoutineSwapController.prototype, method);

      expect(recorded).toMatchObject({
        action: ActivityAction.UPDATE,
        entityType: ActivityEntityType.ROUTINE_SWAP_REQUEST,
      });
      expect(recorded.idFrom?.(context(), null)).toBe(id);
    },
  );

  it('SHOULD record nothing when a refuse only hid an open request (the item stays OPEN)', () => {
    const refuse = descriptor(RoutineSwapController.prototype, 'refuse');

    expect(refuse.skipWhen?.(context({ response: { item: { status: 'OPEN' } } }), null)).toBe(true);
    expect(refuse.skipWhen?.(context({ response: { item: { status: 'REFUSED' } } }), null)).toBe(
      false,
    );
  });
});

describe('RoutineTaskController swap routes', () => {
  it('SHOULD change the owner with the validated strict body AND the date of the path', async () => {
    await tasks.setOwner(request, taskId, '2026-12-25', { reason: 'agreed', userId: other });

    expect(service.setOwner).toHaveBeenCalledWith(userId, taskId, '2026-12-25', {
      reason: 'agreed',
      userId: other,
    });
    await expect(tasks.setOwner(request, taskId, '2026-12-25', { userId: 'nope' })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      tasks.setOwner(request, taskId, '2026-12-25', { extra: 1, userId: other }),
    ).rejects.toThrow(ValidationError);
    await expect(tasks.setOwner(request, taskId, 'tomorrow', { userId: other })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD record the owner change as ROUTINE_TURN_OVERRIDE UPDATE on `<taskId>:<dueDate>`', () => {
    const recorded = descriptor(RoutineTaskController.prototype, 'setOwner');

    expect(recorded).toMatchObject({
      action: ActivityAction.UPDATE,
      entityType: ActivityEntityType.ROUTINE_TURN_OVERRIDE,
    });
    expect(recorded.idFrom?.(context(), null)).toBe(`${taskId}:2026-12-25`);
  });

  it('SHOULD read the turns with the validated range', async () => {
    await tasks.turns(request, taskId, {});
    await tasks.turns(request, taskId, { from: '2026-12-25', to: '2026-12-25' });

    expect(service.taskTurns).toHaveBeenNthCalledWith(1, userId, taskId, {});
    expect(service.taskTurns).toHaveBeenNthCalledWith(2, userId, taskId, {
      from: '2026-12-25',
      to: '2026-12-25',
    });
    await expect(tasks.turns(request, taskId, { from: 'x' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD register the owner and turns routes under routines/tasks', () => {
    expect(Reflect.getMetadata('path', RoutineTaskController.prototype.setOwner)).toBe(
      ':taskId/occurrences/:dueDate/owner',
    );
    expect(Reflect.getMetadata('path', RoutineTaskController.prototype.turns)).toBe(
      ':taskId/turns',
    );
  });
});
