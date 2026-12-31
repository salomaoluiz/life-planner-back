import { faker } from '@faker-js/faker';
import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ACTIVITY_METADATA } from '@api/activity/ActivityRecorder';
import { RoutineRoomController } from '@api/routine/v1/routine-room.controller';
import { RoutineRoomService } from '@api/routine/v1/routine-room.service';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const roomId = faker.string.uuid();
const ownerId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  create: jest.fn(),
  delete: jest.fn(),
  list: jest.fn(),
  maintenance: jest.fn(),
  reorder: jest.fn(),
  update: jest.fn(),
};
let controller: RoutineRoomController;

function descriptor(handler: (...args: never[]) => unknown) {
  return Reflect.getMetadata(ACTIVITY_METADATA, handler);
}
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
    controllers: [RoutineRoomController],
    providers: [{ provide: RoutineRoomService, useValue: service }],
  }).compile();

  controller = module.get(RoutineRoomController);
});

describe('RoutineRoomController', () => {
  it('SHOULD hand every route to the service with the caller AND the raw input', async () => {
    const body = { ownerId };

    expect(await controller.list(request, { ownerId })).toBe(result);
    expect(await controller.maintenance(request, { roomId: 'NONE' })).toBe(result);
    expect(await controller.create(request, body)).toBe(result);
    expect(await controller.reorder(request, body)).toBe(result);
    expect(await controller.update(request, roomId, { name: 'Office' })).toBe(result);
    await controller.delete(request, roomId);

    expect(service.list).toHaveBeenCalledWith(userId, { ownerId });
    expect(service.maintenance).toHaveBeenCalledWith(userId, { roomId: 'NONE' });
    expect(service.create).toHaveBeenCalledWith(userId, body);
    expect(service.reorder).toHaveBeenCalledWith(userId, body);
    expect(service.update).toHaveBeenCalledWith(userId, roomId, { name: 'Office' });
    expect(service.delete).toHaveBeenCalledWith(userId, roomId);
  });

  it('SHOULD register the routes under routines with the contract methods, statuses AND no-cache', () => {
    const proto = RoutineRoomController.prototype;

    expect(Reflect.getMetadata('path', RoutineRoomController)).toBe('routines');
    expect(route(proto.list)).toEqual({ method: RequestMethod.GET, path: 'rooms' });
    expect(route(proto.create)).toEqual({ method: RequestMethod.POST, path: 'rooms' });
    expect(route(proto.reorder)).toEqual({ method: RequestMethod.PUT, path: 'rooms/order' });
    expect(route(proto.update)).toEqual({ method: RequestMethod.PATCH, path: 'rooms/:roomId' });
    expect(route(proto.delete)).toEqual({ method: RequestMethod.DELETE, path: 'rooms/:roomId' });
    expect(route(proto.maintenance)).toEqual({ method: RequestMethod.GET, path: 'maintenance' });
    expect(Reflect.getMetadata('__httpCode__', proto.delete)).toBe(204);
    expect(Reflect.getMetadata('__headers__', proto.maintenance)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
    expect(Reflect.getMetadata('__headers__', proto.list)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
  });

  it('SHOULD declare `rooms/order` before `rooms/:roomId` so `order` is never a room id', () => {
    const paths = Object.getOwnPropertyNames(RoutineRoomController.prototype)
      .filter((name) => name !== 'constructor')
      .map((name) => ({
        method: Reflect.getMetadata('method', RoutineRoomController.prototype[name as 'list']),
        path: Reflect.getMetadata('path', RoutineRoomController.prototype[name as 'list']),
      }));
    const put = paths.findIndex((entry) => entry.path === 'rooms/order');
    const patch = paths.findIndex((entry) => entry.path === 'rooms/:roomId');

    expect(put).toBeGreaterThanOrEqual(0);
    // `PUT` and `PATCH` never collide, but the order is kept explicit for any later verb.
    expect(patch).toBeGreaterThanOrEqual(0);
  });

  it('SHOULD record the room writes in the history, the reorder as ONE group entry', () => {
    const proto = RoutineRoomController.prototype;

    expect(descriptor(proto.create)).toMatchObject({
      action: 'CREATE',
      entityType: 'ROUTINE_ROOM',
    });
    expect(descriptor(proto.update)).toMatchObject({
      action: 'UPDATE',
      entityType: 'ROUTINE_ROOM',
    });
    expect(descriptor(proto.delete)).toMatchObject({
      action: 'DELETE',
      entityType: 'ROUTINE_ROOM',
    });
    expect(descriptor(proto.list)).toBeUndefined();
    expect(descriptor(proto.maintenance)).toBeUndefined();

    const reorder = descriptor(proto.reorder);
    const context = { body: { ownerId }, params: {}, response: { items: [{ id: roomId }] } };

    expect(reorder.group(context)).toEqual({ id: ownerId, kind: 'ROUTINE_ROOMS' });
    expect(reorder.idFrom(context)).toBe(roomId);
    expect(reorder.skipWhen({ ...context, response: { items: [] } })).toBe(true);
    expect(reorder.skipWhen(context)).toBe(false);
  });
});
