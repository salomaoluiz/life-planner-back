import { faker } from '@faker-js/faker';
import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { ACTIVITY_METADATA } from '@api/activity/ActivityRecorder';
import { RoutineExpenseController } from '@api/routine/v1/routine-expense.controller';
import { RoutineExpenseService } from '@api/routine/v1/routine-expense.service';
import { RoutineGroupType, RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const routineId = faker.string.uuid();
const rowId = faker.string.uuid();
const groupId = faker.string.uuid();
const taskId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  candidates: jest.fn(),
  changeTask: jest.fn(),
  expenses: jest.fn(),
  link: jest.fn(),
  unlink: jest.fn(),
};
let controller: RoutineExpenseController;

function route(handler: (...args: never[]) => unknown) {
  return {
    method: Reflect.getMetadata('method', handler),
    path: Reflect.getMetadata('path', handler),
  };
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutineExpenseController],
    providers: [{ provide: RoutineExpenseService, useValue: service }],
  }).compile();

  controller = module.get(RoutineExpenseController);
});

describe('RoutineExpenseController', () => {
  it('SHOULD hand every route to the service with the caller, the ids AND the validated input', async () => {
    const items = [{ groupId, groupType: RoutineGroupType.SINGLE }];

    expect(await controller.expenses(request, routineId, { month: '2026-12' })).toBe(result);
    expect(await controller.candidates(request, routineId, { from: '2026-10-01', q: 'vet' })).toBe(
      result,
    );
    expect(await controller.link(request, routineId, { items, taskId })).toBe(result);
    expect(
      await controller.changeTask(request, routineId, rowId, { scope: 'ALL' }, { taskId: null }),
    ).toBe(result);
    await controller.unlink(request, routineId, rowId, { scope: 'THIS_AND_NEXT' });

    expect(service.expenses).toHaveBeenCalledWith(userId, routineId, { month: '2026-12' });
    expect(service.candidates).toHaveBeenCalledWith(userId, routineId, {
      from: '2026-10-01',
      q: 'vet',
    });
    expect(service.link).toHaveBeenCalledWith(userId, routineId, { items, taskId });
    expect(service.changeTask).toHaveBeenCalledWith(
      userId,
      routineId,
      rowId,
      null,
      RoutineUnlinkScope.ALL,
    );
    expect(service.unlink).toHaveBeenCalledWith(
      userId,
      routineId,
      rowId,
      RoutineUnlinkScope.THIS_AND_NEXT,
    );
  });

  it('SHOULD refuse unknown keys, a bad month, a bad scope, 0 or 101 items AND a bad group type', async () => {
    const one = { groupId, groupType: RoutineGroupType.SPLIT };
    const refused = { status: 400 };

    await expect(controller.expenses(request, routineId, { extra: 1 })).rejects.toMatchObject(
      refused,
    );
    await expect(
      controller.expenses(request, routineId, { month: '2026-13' }),
    ).rejects.toMatchObject(refused);
    await expect(
      controller.candidates(request, routineId, { q: 'x'.repeat(101) }),
    ).rejects.toMatchObject(refused);
    await expect(controller.link(request, routineId, { items: [] })).rejects.toMatchObject(refused);
    await expect(
      controller.link(request, routineId, { items: Array.from({ length: 101 }, () => one) }),
    ).rejects.toMatchObject(refused);
    await expect(
      controller.link(request, routineId, { items: [{ groupId, groupType: 'NOPE' }] }),
    ).rejects.toMatchObject(refused);
    await expect(
      controller.link(request, routineId, { extra: true, items: [one] }),
    ).rejects.toMatchObject(refused);
    await expect(
      controller.changeTask(request, routineId, rowId, { scope: 'SOME' }, { taskId: null }),
    ).rejects.toMatchObject(refused);
    await expect(controller.changeTask(request, routineId, rowId, {}, {})).rejects.toMatchObject(
      refused,
    );
    await expect(
      controller.unlink(request, routineId, rowId, { scope: 'SOME' }),
    ).rejects.toMatchObject(refused);
    expect(service.link).not.toHaveBeenCalled();
  });

  it('SHOULD register the contract routes, statuses AND no-cache on the reads', () => {
    const proto = RoutineExpenseController.prototype;

    expect(Reflect.getMetadata('path', RoutineExpenseController)).toBe('routines');
    expect(route(proto.expenses)).toEqual({ method: RequestMethod.GET, path: ':id/expenses' });
    expect(route(proto.candidates)).toEqual({
      method: RequestMethod.GET,
      path: ':id/expense-candidates',
    });
    expect(route(proto.link)).toEqual({ method: RequestMethod.POST, path: ':id/expense-links' });
    expect(route(proto.changeTask)).toEqual({
      method: RequestMethod.PATCH,
      path: ':id/expense-links/:rowId',
    });
    expect(route(proto.unlink)).toEqual({
      method: RequestMethod.DELETE,
      path: ':id/expense-links/:rowId',
    });
    expect(Reflect.getMetadata('__httpCode__', proto.link)).toBe(200);
    expect(Reflect.getMetadata('__httpCode__', proto.unlink)).toBe(204);
    expect(Reflect.getMetadata('__headers__', proto.expenses)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
    expect(Reflect.getMetadata('__headers__', proto.candidates)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
  });

  it('SHOULD record LINK, UPDATE AND UNLINK on the routine with the rows as a group', () => {
    const proto = RoutineExpenseController.prototype;
    const link = Reflect.getMetadata(ACTIVITY_METADATA, proto.link);
    const update = Reflect.getMetadata(ACTIVITY_METADATA, proto.changeTask);
    const unlink = Reflect.getMetadata(ACTIVITY_METADATA, proto.unlink);
    const context = { params: { id: routineId } };

    expect(link).toMatchObject({
      action: ActivityAction.LINK,
      entityType: ActivityEntityType.ROUTINE,
    });
    expect(update).toMatchObject({
      action: ActivityAction.UPDATE,
      entityType: ActivityEntityType.ROUTINE,
    });
    expect(unlink).toMatchObject({
      action: ActivityAction.UNLINK,
      entityType: ActivityEntityType.ROUTINE,
    });
    expect(link.idFrom(context)).toBe(routineId);
    expect(link.group(context)).toEqual({
      id: routineId,
      kind: ActivityGroupKind.ROUTINE_EXPENSE_LINKS,
    });
    expect(Reflect.getMetadata(ACTIVITY_METADATA, proto.expenses)).toBeUndefined();
  });
});
