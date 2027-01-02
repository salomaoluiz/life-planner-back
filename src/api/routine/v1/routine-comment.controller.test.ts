import { faker } from '@faker-js/faker';
import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { ACTIVITY_METADATA, ActivityDescriptor } from '@api/activity/ActivityRecorder';
import { RoutineCommentController } from '@api/routine/v1/routine-comment.controller';
import { RoutineCommentService } from '@api/routine/v1/routine-comment.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const taskId = faker.string.uuid();
const commentId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const occurrence = { dueDate: '2026-12-23', taskId };
const result = { ok: true };
const service = {
  create: jest.fn(),
  markRead: jest.fn(),
  remove: jest.fn(),
  thread: jest.fn(),
  update: jest.fn(),
};
let controller: RoutineCommentController;

function descriptor(method: keyof RoutineCommentController): ActivityDescriptor {
  return Reflect.getMetadata(ACTIVITY_METADATA, RoutineCommentController.prototype[method]);
}
function route(method: keyof RoutineCommentController): { path: string; verb: number } {
  const handler = RoutineCommentController.prototype[method];

  return {
    path: Reflect.getMetadata('path', handler),
    verb: Reflect.getMetadata('method', handler),
  };
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutineCommentController],
    providers: [{ provide: RoutineCommentService, useValue: service }],
  }).compile();

  controller = module.get(RoutineCommentController);
});

describe('RoutineCommentController', () => {
  it('SHOULD map the five routes to their paths AND verbs', () => {
    expect(route('thread')).toEqual({
      path: 'tasks/:taskId/occurrences/:dueDate/comments',
      verb: RequestMethod.GET,
    });
    expect(route('create')).toEqual({
      path: 'tasks/:taskId/occurrences/:dueDate/comments',
      verb: RequestMethod.POST,
    });
    expect(route('markRead')).toEqual({
      path: 'tasks/:taskId/occurrences/:dueDate/comments/read',
      verb: RequestMethod.PUT,
    });
    expect(route('update')).toEqual({ path: 'comments/:commentId', verb: RequestMethod.PATCH });
    expect(route('remove')).toEqual({ path: 'comments/:commentId', verb: RequestMethod.DELETE });
  });

  it('SHOULD read the thread AND pass the validated params', async () => {
    expect(await controller.thread(request, occurrence)).toBe(result);
    expect(service.thread).toHaveBeenCalledWith(userId, taskId, '2026-12-23');
  });

  it('SHOULD create, edit, delete AND mark read with the validated bodies', async () => {
    await controller.create(request, occurrence, { body: 'oi' });
    await controller.update(request, { commentId }, { body: 'novo' });
    await controller.remove(request, { commentId });
    await controller.markRead(request, occurrence, { lastReadAt: '2026-12-23T12:00:00.000Z' });

    expect(service.create).toHaveBeenCalledWith(userId, taskId, '2026-12-23', 'oi');
    expect(service.update).toHaveBeenCalledWith(userId, commentId, 'novo');
    expect(service.remove).toHaveBeenCalledWith(userId, commentId);
    expect(service.markRead).toHaveBeenCalledWith(
      userId,
      taskId,
      '2026-12-23',
      '2026-12-23T12:00:00.000Z',
    );
  });

  it('SHOULD refuse a bad date, a bad id, a missing body AND unknown fields with 400', async () => {
    await expect(controller.thread(request, { dueDate: '2026-02-30', taskId })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      controller.thread(request, { dueDate: '2026-12-23', taskId: 'x' }),
    ).rejects.toThrow(ValidationError);
    await expect(controller.create(request, occurrence, {})).rejects.toThrow(ValidationError);
    await expect(controller.create(request, occurrence, { body: 'a', extra: 1 })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.update(request, { commentId: 'x' }, { body: 'a' })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      controller.markRead(request, occurrence, { lastReadAt: 'yesterday' }),
    ).rejects.toThrow(ValidationError);
    expect(service.create).not.toHaveBeenCalled();
    expect(service.thread).not.toHaveBeenCalled();
  });

  it('SHOULD record history for create, edit AND delete only, never for the read or the read state', () => {
    expect(descriptor('create')).toMatchObject({
      action: ActivityAction.CREATE,
      entityType: ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT,
    });
    expect(descriptor('update')).toMatchObject({ action: ActivityAction.UPDATE });
    expect(descriptor('remove')).toMatchObject({ action: ActivityAction.DELETE });
    expect(descriptor('thread')).toBeUndefined();
    expect(descriptor('markRead')).toBeUndefined();

    const context = {
      body: {},
      params: { commentId },
      query: {},
      response: { item: { id: 'c-1' } },
      startedAt: new Date(),
      userId,
    };

    expect(descriptor('create').idFrom?.(context, null)).toBe('c-1');
    expect(descriptor('update').idFrom?.(context, null)).toBe(commentId);
    expect(descriptor('remove').idFrom?.(context, null)).toBe(commentId);
  });

  it('SHOULD answer the GET with a private no-cache header', () => {
    expect(Reflect.getMetadata('__headers__', RoutineCommentController.prototype.thread)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
  });
});
