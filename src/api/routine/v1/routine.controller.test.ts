import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ACTIVITY_METADATA } from '@api/activity/ActivityRecorder';
import { RoutineBalanceController } from '@api/routine/v1/routine-balance.controller';
import { RoutineCommentController } from '@api/routine/v1/routine-comment.controller';
import { RoutineExpenseController } from '@api/routine/v1/routine-expense.controller';
import { RoutineGoalController } from '@api/routine/v1/routine-goal.controller';
import { RoutineMarkController } from '@api/routine/v1/routine-mark.controller';
import { RoutineNoticeController } from '@api/routine/v1/routine-notice.controller';
import { RoutinePointsController } from '@api/routine/v1/routine-points.controller';
import { RoutineRoomController } from '@api/routine/v1/routine-room.controller';
import { RoutineSwapController } from '@api/routine/v1/routine-swap.controller';
import { RoutineTaskController } from '@api/routine/v1/routine-task.controller';
import { RoutineTemplateController } from '@api/routine/v1/routine-template.controller';
import { RoutineController } from '@api/routine/v1/routine.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const taskId = faker.string.uuid();
const ownerId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  create: jest.fn(),
  createTask: jest.fn(),
  delete: jest.fn(),
  deleteTask: jest.fn(),
  get: jest.fn(),
  list: jest.fn(),
  taskHistory: jest.fn(),
  update: jest.fn(),
  updateTask: jest.fn(),
};

let routines: RoutineController;
let tasks: RoutineTaskController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutineTaskController, RoutineController],
    providers: [{ provide: RoutineService, useValue: service }],
  }).compile();

  routines = module.get(RoutineController);
  tasks = module.get(RoutineTaskController);
});

describe('RoutineController', () => {
  it('SHOULD list with the validated query (archived defaults to false)', async () => {
    expect(await routines.list(request, {})).toBe(result);
    await routines.list(request, { archived: 'true', cursor: 'abc', ownerId });

    expect(service.list).toHaveBeenNthCalledWith(1, userId, { archived: false });
    expect(service.list).toHaveBeenNthCalledWith(2, userId, {
      archived: true,
      cursor: 'abc',
      ownerId,
    });
    await expect(routines.list(request, { ownerId: 'nope' })).rejects.toThrow(ValidationError);
    await expect(routines.list(request, { archived: 'maybe' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD pass the routine routes to the service with the caller', async () => {
    const body = { name: 'House' };

    await routines.create(request, body);
    await routines.get(request, id);
    await routines.update(request, id, { archived: true });
    await routines.delete(request, id);
    await routines.createTask(request, id, { name: 'Trash' });

    expect(service.create).toHaveBeenCalledWith(userId, body);
    expect(service.get).toHaveBeenCalledWith(userId, id);
    expect(service.update).toHaveBeenCalledWith(userId, id, { archived: true });
    expect(service.delete).toHaveBeenCalledWith(userId, id);
    expect(service.createTask).toHaveBeenCalledWith(userId, id, { name: 'Trash' });
  });
});

describe('RoutineTaskController', () => {
  it('SHOULD pass the task routes to the service with the caller', async () => {
    await tasks.update(request, taskId, { archived: false });
    await tasks.delete(request, taskId);

    expect(service.updateTask).toHaveBeenCalledWith(userId, taskId, { archived: false });
    expect(service.deleteTask).toHaveBeenCalledWith(userId, taskId);
  });

  it('SHOULD be registered before the routine controller (so `tasks` is never a routine id)', () => {
    const controllers = Reflect.getMetadata(
      'controllers',
      jest.requireActual('@api/routine/routine.module').RoutineAPIModule,
    ) as unknown[];

    expect(controllers).toEqual([
      RoutineCommentController,
      RoutineGoalController,
      RoutineRoomController,
      RoutineTemplateController,
      RoutineNoticeController,
      RoutineSwapController,
      RoutinePointsController,
      RoutineBalanceController,
      RoutineMarkController,
      RoutineTaskController,
      RoutineExpenseController,
      RoutineController,
    ]);
  });

  it('SHOULD route PATCH routines/tasks/<uuid> to the task controller (path metadata)', () => {
    expect(Reflect.getMetadata('path', RoutineTaskController)).toBe('routines/tasks');
    expect(Reflect.getMetadata('path', RoutineController)).toBe('routines');
  });

  describe('task history (spec 182)', () => {
    it('SHOULD read the history with the validated query (period AND month optional)', async () => {
      expect(await tasks.history(request, taskId, {})).toBe(result);
      await tasks.history(request, taskId, { month: '2026-11', period: '90D' });

      expect(service.taskHistory).toHaveBeenNthCalledWith(1, userId, taskId, {});
      expect(service.taskHistory).toHaveBeenNthCalledWith(2, userId, taskId, {
        month: '2026-11',
        period: '90D',
      });
    });

    it('SHOULD refuse a bad month, a bad period AND an unknown key with 400', async () => {
      await expect(tasks.history(request, taskId, { month: '2026-13' })).rejects.toThrow(
        ValidationError,
      );
      await expect(tasks.history(request, taskId, { period: '7D' })).rejects.toThrow(
        ValidationError,
      );
      await expect(tasks.history(request, taskId, { extra: '1' })).rejects.toThrow(ValidationError);
      expect(service.taskHistory).not.toHaveBeenCalled();
    });

    it('SHOULD register GET routines/tasks/:taskId/history before routines/:id, with no-cache validation', () => {
      expect(Reflect.getMetadata('path', RoutineTaskController)).toBe('routines/tasks');
      expect(Reflect.getMetadata('path', RoutineTaskController.prototype.history)).toBe(
        ':taskId/history',
      );
      expect(Reflect.getMetadata('__headers__', RoutineTaskController.prototype.history)).toEqual([
        { name: 'Cache-Control', value: 'private, no-cache' },
      ]);
    });
  });

  it('SHOULD record the routine create with the task group and templateName only when tasks are sent (spec 184)', () => {
    const create = Reflect.getMetadata(ACTIVITY_METADATA, RoutineController.prototype.create);
    const base = { params: {}, query: {}, startedAt: new Date(), userId };
    const withTasks = {
      ...base,
      body: { tasks: [{}], templateName: 'Weekly' },
      response: { item: { id: 'r-1' } },
    };
    const plain = { ...base, body: {}, response: { item: { id: 'r-1' } } };

    expect(create.group(withTasks)).toEqual({ id: 'r-1', kind: 'ROUTINE_TASKS' });
    expect(create.group(plain)).toBeUndefined();
    expect(create.extra(withTasks)).toEqual({ templateName: 'Weekly' });
    expect(create.extra(plain)).toEqual({});
  });
});
