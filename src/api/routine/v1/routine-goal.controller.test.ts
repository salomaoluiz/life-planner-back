import { faker } from '@faker-js/faker';
import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ACTIVITY_METADATA } from '@api/activity/ActivityRecorder';
import { RoutineGoalController } from '@api/routine/v1/routine-goal.controller';
import { RoutineGoalService } from '@api/routine/v1/routine-goal.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const taskId = faker.string.uuid();
const entryId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const params = { dueDate: '2027-01-04', taskId };
const service = {
  addEntry: jest.fn(),
  day: jest.fn(),
  deleteEntry: jest.fn(),
  deleteLast: jest.fn(),
};
let controller: RoutineGoalController;

function route(method: keyof RoutineGoalController): { path: string; verb: number } {
  const handler = RoutineGoalController.prototype[method];

  return {
    path: Reflect.getMetadata('path', handler),
    verb: Reflect.getMetadata('method', handler),
  };
}

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    controllers: [RoutineGoalController],
    providers: [{ provide: RoutineGoalService, useValue: service }],
  }).compile();

  controller = module.get(RoutineGoalController);
});

describe('RoutineGoalController', () => {
  it('SHOULD map the four routes to their paths AND verbs', () => {
    expect(route('day')).toEqual({
      path: 'tasks/:taskId/goal-days/:dueDate',
      verb: RequestMethod.GET,
    });
    expect(route('addEntry')).toEqual({
      path: 'tasks/:taskId/goal-days/:dueDate/entries',
      verb: RequestMethod.POST,
    });
    expect(route('deleteLast')).toEqual({
      path: 'tasks/:taskId/goal-days/:dueDate/entries/last',
      verb: RequestMethod.DELETE,
    });
    expect(route('deleteEntry')).toEqual({
      path: 'goal-entries/:entryId',
      verb: RequestMethod.DELETE,
    });
    expect(Reflect.getMetadata('path', RoutineGoalController)).toBe('routines');
  });

  it('SHOULD read the day with no-cache validation', async () => {
    service.day.mockResolvedValue({ ok: true });

    expect(await controller.day(request, params)).toEqual({ ok: true });
    expect(service.day).toHaveBeenCalledWith(userId, taskId, '2027-01-04');
    expect(Reflect.getMetadata('__headers__', RoutineGoalController.prototype.day)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
  });

  it('SHOULD answer 201 for a new entry and 200 for a replayed client id', async () => {
    const response = { status: jest.fn() };
    const body = { amount: 2, clientId: faker.string.uuid() };

    service.addEntry.mockResolvedValueOnce({ body: { entry: 1 }, status: 201 });
    service.addEntry.mockResolvedValueOnce({ body: { entry: 1 }, status: 200 });

    expect(await controller.addEntry(request, params, body, response)).toEqual({ entry: 1 });
    expect(response.status).toHaveBeenLastCalledWith(201);

    await controller.addEntry(request, params, body, response);

    expect(response.status).toHaveBeenLastCalledWith(200);
    expect(service.addEntry).toHaveBeenCalledWith(userId, taskId, '2027-01-04', body);
  });

  it('SHOULD refuse a body with a field it does not know and a bad date or id', async () => {
    const response = { status: jest.fn() };

    await expect(
      controller.addEntry(request, params, { amount: 1, source: 'GOAL' }, response),
    ).rejects.toThrow(ValidationError);
    await expect(
      controller.addEntry(request, { ...params, dueDate: '2027-02-30' }, { amount: 1 }, response),
    ).rejects.toThrow(ValidationError);
    await expect(controller.deleteEntry(request, { entryId: 'x' })).rejects.toThrow(
      ValidationError,
    );
    expect(service.addEntry).not.toHaveBeenCalled();
  });

  it('SHOULD delete the last entry and an entry by id', async () => {
    service.deleteLast.mockResolvedValue({ ok: 1 });
    service.deleteEntry.mockResolvedValue({ ok: 2 });

    expect(await controller.deleteLast(request, params)).toEqual({ ok: 1 });
    expect(await controller.deleteEntry(request, { entryId })).toEqual({ ok: 2 });
    expect(service.deleteLast).toHaveBeenCalledWith(userId, taskId, '2027-01-04');
    expect(service.deleteEntry).toHaveBeenCalledWith(userId, entryId);
  });

  it('SHOULD record no history on any route (FR 24)', () => {
    for (const method of ['addEntry', 'day', 'deleteEntry', 'deleteLast'] as const) {
      expect(Reflect.getMetadata(ACTIVITY_METADATA, RoutineGoalController.prototype[method])).toBe(
        undefined,
      );
    }
  });
});
