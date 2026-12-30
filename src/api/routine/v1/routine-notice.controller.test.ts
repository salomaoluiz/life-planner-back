import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ACTIVITY_METADATA } from '@api/activity/ActivityRecorder';
import { RoutineNoticeController } from '@api/routine/v1/routine-notice.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = { notices: jest.fn(), noticesToday: jest.fn(), setNotices: jest.fn() };
let controller: RoutineNoticeController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [RoutineNoticeController],
    providers: [{ provide: RoutineService, useValue: service }],
  }).compile();

  controller = module.get(RoutineNoticeController);
});

describe('RoutineNoticeController', () => {
  it('SHOULD delegate the three reads and the write with the caller id and the validated body', async () => {
    expect(await controller.today(request)).toBe(result);
    expect(await controller.notices(request, id)).toBe(result);
    expect(await controller.setMuted(request, id, { muted: true })).toBe(result);

    expect(service.noticesToday).toHaveBeenCalledWith(userId);
    expect(service.notices).toHaveBeenCalledWith(userId, id);
    expect(service.setNotices).toHaveBeenCalledWith(userId, id, { muted: true });
  });

  it('SHOULD refuse a body that is not strictly { muted: boolean } with 400', async () => {
    await expect(controller.setMuted(request, id, { muted: 'x' })).rejects.toThrow(ValidationError);
    await expect(controller.setMuted(request, id, { extra: 1, muted: true })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.setMuted(request, id, {})).rejects.toThrow(ValidationError);
    expect(service.setNotices).not.toHaveBeenCalled();
  });

  it('SHOULD register the paths, the no-cache reads and no activity entry on the write', () => {
    const proto = RoutineNoticeController.prototype;

    expect(Reflect.getMetadata('path', RoutineNoticeController)).toBe('routines');
    expect(Reflect.getMetadata('path', proto.today)).toBe('notices/today');
    expect(Reflect.getMetadata('path', proto.notices)).toBe(':id/notices');
    expect(Reflect.getMetadata('path', proto.setMuted)).toBe(':id/notices');
    expect(Reflect.getMetadata('__headers__', proto.today)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
    expect(Reflect.getMetadata('__headers__', proto.notices)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
    expect(Reflect.getMetadata(ACTIVITY_METADATA, proto.setMuted)).toBeUndefined();
  });
});
