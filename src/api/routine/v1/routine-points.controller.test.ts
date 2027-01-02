import { faker } from '@faker-js/faker';
import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { ACTIVITY_METADATA, ActivityDescriptor } from '@api/activity/ActivityRecorder';
import { RoutinePointsController } from '@api/routine/v1/routine-points.controller';
import { RoutinePointsService } from '@api/routine/v1/routine-points.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const familyId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  archiveReward: jest.fn(),
  cancel: jest.fn(),
  clearGoal: jest.fn(),
  confirm: jest.fn(),
  createReward: jest.fn(),
  ledger: jest.fn(),
  overview: jest.fn(),
  refuse: jest.fn(),
  request: jest.fn(),
  setEnabled: jest.fn(),
  setGoal: jest.fn(),
  updateReward: jest.fn(),
};
let controller: RoutinePointsController;

function context(overrides: Record<string, unknown> = {}) {
  return {
    body: { familyId },
    params: { id },
    query: { familyId },
    response: undefined,
    startedAt: new Date(),
    userId,
    ...overrides,
  };
}
function descriptor(method: keyof RoutinePointsController): ActivityDescriptor {
  return Reflect.getMetadata(ACTIVITY_METADATA, RoutinePointsController.prototype[method]);
}
function route(method: keyof RoutinePointsController): { path: string; verb: number } {
  const handler = RoutinePointsController.prototype[method];

  return {
    path: Reflect.getMetadata('path', handler),
    verb: Reflect.getMetadata('method', handler),
  };
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutinePointsController],
    providers: [{ provide: RoutinePointsService, useValue: service }],
  }).compile();

  controller = module.get(RoutinePointsController);
});

describe('RoutinePointsController', () => {
  it('SHOULD read the overview AND the ledger with the validated query', async () => {
    expect(await controller.overview(request, { familyId })).toBe(result);
    await controller.ledger(request, { cursor: 'c', familyId, month: '2026-12' });

    expect(service.overview).toHaveBeenCalledWith(userId, familyId);
    expect(service.ledger).toHaveBeenCalledWith(userId, {
      cursor: 'c',
      familyId,
      month: '2026-12',
    });
  });

  it('SHOULD refuse a missing family, a bad month AND unknown fields with 400', async () => {
    await expect(controller.overview(request, {})).rejects.toThrow(ValidationError);
    await expect(controller.ledger(request, { familyId, month: '2026-13' })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.setSettings(request, { enabled: 'yes', familyId })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.setGoal(request, { familyId, points: 0, reward: 'x' })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.setGoal(request, { familyId, points: 10, reward: '' })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      controller.createReward(request, { familyId, name: 'x', points: 100_001 }),
    ).rejects.toThrow(ValidationError);
    await expect(
      controller.createReward(request, { extra: 1, familyId, name: 'x', points: 5 }),
    ).rejects.toThrow(ValidationError);
    await expect(controller.deleteGoal(request, {})).rejects.toThrow(ValidationError);
    await expect(controller.patchReward(request, id, { points: 0 })).rejects.toThrow(
      ValidationError,
    );
    expect(service.overview).not.toHaveBeenCalled();
    expect(service.createReward).not.toHaveBeenCalled();
  });

  it('SHOULD pass the bodies of the writes to the service', async () => {
    await controller.setSettings(request, { enabled: true, familyId });
    await controller.setGoal(request, { familyId, points: 1500, reward: 'Dinner out' });
    await controller.deleteGoal(request, { familyId });
    await controller.createReward(request, {
      description: 'd',
      familyId,
      name: 'Movie',
      points: 30,
    });
    await controller.patchReward(request, id, { description: null, points: 40 });
    await controller.deleteReward(request, id);
    await controller.request(request, id, undefined);
    await controller.request(request, id, { note: 'hi' });
    await controller.confirm(request, id);
    await controller.refuse(request, id, { reason: 'no' });
    await controller.refuse(request, id, undefined);
    await controller.cancel(request, id);

    expect(service.setEnabled).toHaveBeenCalledWith(userId, { enabled: true, familyId });
    expect(service.setGoal).toHaveBeenCalledWith(userId, {
      familyId,
      points: 1500,
      reward: 'Dinner out',
    });
    expect(service.clearGoal).toHaveBeenCalledWith(userId, familyId);
    expect(service.createReward).toHaveBeenCalledWith(userId, {
      description: 'd',
      familyId,
      name: 'Movie',
      points: 30,
    });
    expect(service.updateReward).toHaveBeenCalledWith(userId, id, {
      description: null,
      points: 40,
    });
    expect(service.archiveReward).toHaveBeenCalledWith(userId, id);
    expect(service.request).toHaveBeenNthCalledWith(1, userId, id, {});
    expect(service.request).toHaveBeenNthCalledWith(2, userId, id, { note: 'hi' });
    expect(service.confirm).toHaveBeenCalledWith(userId, id);
    expect(service.refuse).toHaveBeenNthCalledWith(1, userId, id, { reason: 'no' });
    expect(service.refuse).toHaveBeenNthCalledWith(2, userId, id, {});
    expect(service.cancel).toHaveBeenCalledWith(userId, id);
  });

  it('SHOULD register the 12 static routes under routines with their verbs', () => {
    expect(Reflect.getMetadata('path', RoutinePointsController)).toBe('routines');
    expect(
      (
        [
          'overview',
          'ledger',
          'setSettings',
          'setGoal',
          'deleteGoal',
          'createReward',
          'patchReward',
          'deleteReward',
          'request',
          'confirm',
          'refuse',
          'cancel',
        ] as const
      ).map((method) => route(method)),
    ).toEqual([
      { path: 'points', verb: RequestMethod.GET },
      { path: 'points/ledger', verb: RequestMethod.GET },
      { path: 'points/settings', verb: RequestMethod.PUT },
      { path: 'points/goal', verb: RequestMethod.PUT },
      { path: 'points/goal', verb: RequestMethod.DELETE },
      { path: 'rewards', verb: RequestMethod.POST },
      { path: 'rewards/:id', verb: RequestMethod.PATCH },
      { path: 'rewards/:id', verb: RequestMethod.DELETE },
      { path: 'rewards/:id/redemptions', verb: RequestMethod.POST },
      { path: 'redemptions/:id/confirm', verb: RequestMethod.POST },
      { path: 'redemptions/:id/refuse', verb: RequestMethod.POST },
      { path: 'redemptions/:id/cancel', verb: RequestMethod.POST },
    ]);
  });

  it('SHOULD answer 201 on the creates, 204 on the deletes AND 200 elsewhere', () => {
    function code(method: keyof RoutinePointsController): number {
      return Reflect.getMetadata('__httpCode__', RoutinePointsController.prototype[method]);
    }

    expect([code('createReward'), code('request')]).toEqual([201, 201]);
    expect([code('deleteGoal'), code('deleteReward')]).toEqual([204, 204]);
    expect(
      (['setSettings', 'setGoal', 'patchReward', 'confirm', 'refuse', 'cancel'] as const).map(code),
    ).toEqual([200, 200, 200, 200, 200, 200]);
  });

  it('SHOULD read with no-cache validation', () => {
    for (const method of ['overview', 'ledger'] as const) {
      expect(Reflect.getMetadata('__headers__', RoutinePointsController.prototype[method])).toEqual(
        [{ name: 'Cache-Control', value: 'private, no-cache' }],
      );
    }
  });

  it('SHOULD record the switch AND the goal as the settings of the family in the request', () => {
    for (const method of ['setSettings', 'setGoal', 'deleteGoal'] as const) {
      const recorded = descriptor(method);

      expect(recorded).toMatchObject({
        action: ActivityAction.UPDATE,
        entityType: ActivityEntityType.ROUTINE_POINTS_SETTINGS,
      });
      expect(recorded.idFrom?.(context(), null)).toBe(familyId);
    }

    expect(descriptor('setSettings').idFrom?.(context({ body: {} }), null)).toBeUndefined();
    expect(descriptor('deleteGoal').idFrom?.(context({ query: {} }), null)).toBeUndefined();
  });

  it('SHOULD record the rewards AND the redemptions', () => {
    expect(descriptor('createReward')).toMatchObject({
      action: ActivityAction.CREATE,
      entityType: ActivityEntityType.ROUTINE_REWARD,
    });
    expect(
      descriptor('createReward').idFrom?.(context({ response: { item: { id: 'new' } } }), null),
    ).toBe('new');
    expect(descriptor('request')).toMatchObject({
      action: ActivityAction.CREATE,
      entityType: ActivityEntityType.ROUTINE_REWARD_REDEMPTION,
    });
    expect(descriptor('request').idFrom?.(context({ response: { item: { id: 'q' } } }), null)).toBe(
      'q',
    );

    for (const method of ['patchReward', 'deleteReward'] as const) {
      expect(descriptor(method)).toMatchObject({
        action: ActivityAction.UPDATE,
        entityType: ActivityEntityType.ROUTINE_REWARD,
      });
      expect(descriptor(method).idFrom?.(context(), null)).toBe(id);
    }

    for (const method of ['confirm', 'refuse', 'cancel'] as const) {
      expect(descriptor(method)).toMatchObject({
        action: ActivityAction.UPDATE,
        entityType: ActivityEntityType.ROUTINE_REWARD_REDEMPTION,
      });
      expect(descriptor(method).idFrom?.(context(), null)).toBe(id);
    }
  });
});
