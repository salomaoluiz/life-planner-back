import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { ACTIVITY_METADATA, ActivityDescriptor } from '@api/activity/ActivityRecorder';
import { RoutineMarkController } from '@api/routine/v1/routine-mark.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { markId } from '@routine/domain/service/MarkRules';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const taskId = faker.string.uuid();
const ownerId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  day: jest.fn(),
  deleteMark: jest.fn(),
  home: jest.fn(),
  overdue: jest.fn(),
  personReport: jest.fn(),
  report: jest.fn(),
  setMark: jest.fn(),
  skipBatch: jest.fn(),
  week: jest.fn(),
};
let controller: RoutineMarkController;

function context(startedAt = new Date()) {
  return {
    body: {},
    params: { dueDate: '2026-12-21', taskId },
    query: {},
    response: undefined,
    startedAt,
    userId,
  };
}
function descriptor(method: keyof RoutineMarkController): ActivityDescriptor {
  return Reflect.getMetadata(ACTIVITY_METADATA, RoutineMarkController.prototype[method]);
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutineMarkController],
    providers: [{ provide: RoutineService, useValue: service }],
  }).compile();

  controller = module.get(RoutineMarkController);
});

describe('RoutineMarkController', () => {
  it('SHOULD read the day with the validated query', async () => {
    expect(await controller.day(request, {})).toBe(result);
    await controller.day(request, { date: '2026-12-22', ownerId });

    expect(service.day).toHaveBeenNthCalledWith(1, userId, {});
    expect(service.day).toHaveBeenNthCalledWith(2, userId, { date: '2026-12-22', ownerId });
    await expect(controller.day(request, { date: '22/12' })).rejects.toThrow(ValidationError);
    await expect(controller.day(request, { ownerId: 'nope' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read the home card with the validated owner ids (spec 181)', async () => {
    const other = faker.string.uuid();

    expect(await controller.home(request, {})).toBe(result);
    await controller.home(request, { ownerIds: ownerId });
    await controller.home(request, { ownerIds: `${ownerId}, ${other},${ownerId}` });

    expect(service.home).toHaveBeenNthCalledWith(1, userId, {});
    expect(service.home).toHaveBeenNthCalledWith(2, userId, { ownerIds: [ownerId] });
    expect(service.home).toHaveBeenNthCalledWith(3, userId, { ownerIds: [ownerId, other] });
    await expect(controller.home(request, { ownerIds: 'nope' })).rejects.toThrow(ValidationError);
    await expect(controller.home(request, { ownerIds: '' })).rejects.toThrow(ValidationError);
    await expect(
      controller.home(request, {
        ownerIds: Array.from({ length: 51 }, () => faker.string.uuid()).join(','),
      }),
    ).rejects.toThrow(ValidationError);
    await expect(controller.home(request, { other: '1' })).rejects.toThrow(ValidationError);
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.home)).toBe('home');
    expect(Reflect.getMetadata('__headers__', RoutineMarkController.prototype.home)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
    expect(
      Reflect.getMetadata(ACTIVITY_METADATA, RoutineMarkController.prototype.home),
    ).toBeUndefined();
  });

  it('SHOULD read the week with the validated query (spec 178)', async () => {
    expect(await controller.week(request, {})).toBe(result);
    await controller.week(request, { ownerId, week: '2026-12-21' });

    expect(service.week).toHaveBeenNthCalledWith(1, userId, {});
    expect(service.week).toHaveBeenNthCalledWith(2, userId, { ownerId, week: '2026-12-21' });
    await expect(controller.week(request, { week: '21/12' })).rejects.toThrow(ValidationError);
    await expect(controller.week(request, { ownerId: 'nope' })).rejects.toThrow(ValidationError);
    await expect(controller.week(request, { other: '1' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read the report with the validated query and its defaults (spec 183)', async () => {
    expect(await controller.report(request, {})).toBe(result);
    await controller.report(request, { ownerId: 'PERSONAL', period: 'MONTH', start: '2026-12-01' });

    expect(service.report).toHaveBeenNthCalledWith(1, userId, { ownerId: 'ALL', period: 'WEEK' });
    expect(service.report).toHaveBeenNthCalledWith(2, userId, {
      ownerId: 'PERSONAL',
      period: 'MONTH',
      start: '2026-12-01',
    });
    await expect(controller.report(request, { period: 'DAILY' })).rejects.toThrow(ValidationError);
    await expect(controller.report(request, { start: '2026-13-40' })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.report(request, { ownerId: 'nope' })).rejects.toThrow(ValidationError);
    await expect(controller.report(request, { other: '1' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read the person report with the key AND the filter (spec 183)', async () => {
    expect(await controller.personReport(request, 'fm-abc1234567', {})).toBe(result);
    await controller.personReport(request, userId, { filter: 'COVERED', ownerId });

    expect(service.personReport).toHaveBeenNthCalledWith(1, userId, 'fm-abc1234567', {
      filter: 'ALL',
      ownerId: 'ALL',
      period: 'WEEK',
    });
    expect(service.personReport).toHaveBeenNthCalledWith(2, userId, userId, {
      filter: 'COVERED',
      ownerId,
      period: 'WEEK',
    });
    await expect(controller.personReport(request, userId, { filter: 'ALL2' })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.personReport(request, 'x'.repeat(65), {})).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.personReport(request, '', {})).rejects.toThrow(ValidationError);
  });

  it('SHOULD read the overdue list with the validated query (spec 179)', async () => {
    expect(await controller.overdue(request, {})).toBe(result);
    await controller.overdue(request, { ownerId });

    expect(service.overdue).toHaveBeenNthCalledWith(1, userId, {});
    expect(service.overdue).toHaveBeenNthCalledWith(2, userId, { ownerId });
    await expect(controller.overdue(request, { ownerId: 'nope' })).rejects.toThrow(ValidationError);
    await expect(controller.overdue(request, { other: '1' })).rejects.toThrow(ValidationError);
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.overdue)).toBe('overdue');
    expect(Reflect.getMetadata('__headers__', RoutineMarkController.prototype.overdue)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
  });

  it('SHOULD pass the mark routes to the service with the caller', async () => {
    await controller.setMark(request, taskId, '2026-12-21', { status: 'DONE' });
    await controller.delete(request, taskId, '2026-12-21');

    expect(service.setMark).toHaveBeenCalledWith(userId, taskId, '2026-12-21', { status: 'DONE' });
    expect(service.deleteMark).toHaveBeenCalledWith(userId, taskId, '2026-12-21');
  });

  it('SHOULD register the routes under routines with the day route static', () => {
    expect(Reflect.getMetadata('path', RoutineMarkController)).toBe('routines');
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.day)).toBe('day');
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.week)).toBe('week');
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.report)).toBe('report');
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.personReport)).toBe(
      'report/person/:userKey',
    );
    expect(Reflect.getMetadata('__headers__', RoutineMarkController.prototype.report)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
    expect(
      Reflect.getMetadata(ACTIVITY_METADATA, RoutineMarkController.prototype.report),
    ).toBeUndefined();
    expect(Reflect.getMetadata('__headers__', RoutineMarkController.prototype.week)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.setMark)).toBe(
      'tasks/:taskId/marks/:dueDate',
    );
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.delete)).toBe(
      'tasks/:taskId/marks/:dueDate',
    );
  });

  it('SHOULD put what the mark took out of the stock in the history entry (names, never ids of people)', () => {
    const put = descriptor('setMark');
    const extra = put.extra as (c: unknown, s: unknown) => Record<string, unknown>;
    const withStock = {
      ...context(),
      response: {
        consumption: [
          { consumed: '0.200', description: 'Dog food', itemId: 'i-1', unit: 'kilogram' },
          { consumed: '0.000', description: 'Soap', itemId: 'i-2', skipped: 'USER', unit: 'unit' },
        ],
      },
    };

    expect(extra(withStock, {})).toEqual({
      consumption: [
        { consumed: '0.200', name: 'Dog food', unit: 'kilogram' },
        { consumed: '0.000', name: 'Soap', skipped: 'USER', unit: 'unit' },
      ],
    });
    expect(extra(context(), {})).toEqual({});
    expect(extra({ ...context(), response: { consumption: [] } }, {})).toEqual({});
  });

  it('SHOULD record the PUT as a CREATE without a before AND an UPDATE with one, on the mark id', () => {
    const put = descriptor('setMark');
    const snapshot = { entityId: 'x' } as never;

    expect(put.entityType).toBe(ActivityEntityType.ROUTINE_TASK_MARK);
    expect(put.idFrom?.(context(), null)).toBe(markId(taskId, '2026-12-21'));
    expect(
      (put.entryAction as (c: unknown, s: unknown) => ActivityAction)(context(), {
        after: snapshot,
        before: null,
      }),
    ).toBe(ActivityAction.CREATE);
    expect(
      (put.entryAction as (c: unknown, s: unknown) => ActivityAction)(context(), {
        after: snapshot,
        before: snapshot,
      }),
    ).toBe(ActivityAction.UPDATE);
  });

  it('SHOULD record the DELETE only when a mark existed', () => {
    const del = descriptor('delete');

    expect(del.action).toBe(ActivityAction.DELETE);
    expect(del.idFrom?.(context(), null)).toBe(markId(taskId, '2026-12-21'));
    expect(del.skipWhen?.(context(), null)).toBe(true);
    expect(del.skipWhen?.(context(), { entityId: 'x' } as never)).toBe(false);
  });

  it('SHOULD validate AND pass the skip batch body, one dated group entry (spec 179)', async () => {
    const body = { dueDates: ['2026-12-19', '2026-12-17'], reason: 'x', reasonKey: 'NO_TIME' };

    expect(await controller.skipBatch(request, taskId, body)).toBe(result);
    expect(service.skipBatch).toHaveBeenCalledWith(userId, taskId, body);
    await expect(controller.skipBatch(request, taskId, { dueDates: [] })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      controller.skipBatch(request, taskId, { dueDates: ['2026-12-19', '2026-12-19'] }),
    ).rejects.toThrow(ValidationError);
    await expect(
      controller.skipBatch(request, taskId, {
        dueDates: Array.from({ length: 15 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`),
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      controller.skipBatch(request, taskId, { dueDates: ['2026-12-19'], other: 1 }),
    ).rejects.toThrow(ValidationError);
    expect(Reflect.getMetadata('path', RoutineMarkController.prototype.skipBatch)).toBe(
      'tasks/:taskId/marks/skip-batch',
    );

    const meta = descriptor('skipBatch');
    const batchContext = { ...context(), body };

    expect(meta.entityType).toBe(ActivityEntityType.ROUTINE_TASK_MARK);
    expect(meta.group?.(batchContext, null)).toEqual({
      id: `${taskId}|2026-12-17|2026-12-19`,
      kind: ActivityGroupKind.ROUTINE_TASK_MARKS,
    });
    expect(meta.idFrom?.(batchContext, null)).toBe(markId(taskId, '2026-12-17'));
    expect(meta.group?.({ ...batchContext, body: {} }, null)?.id).toBeUndefined();
  });

  it('SHOULD list the comment written with a mark as a group item of the mark entry (spec 190)', () => {
    const meta = descriptor('setMark');
    const withComment = { ...context(), body: { comment: { body: 'oi' }, status: 'SKIPPED' } };

    expect(meta.group?.(withComment, null)).toEqual({
      id: `${taskId}|2026-12-21`,
      kind: ActivityGroupKind.ROUTINE_MARK_COMMENTS,
    });
    expect(meta.group?.({ ...withComment, body: { status: 'DONE' } }, null)).toBeUndefined();
  });
});
