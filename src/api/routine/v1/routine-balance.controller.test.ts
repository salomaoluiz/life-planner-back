import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { RoutineBalanceController } from '@api/routine/v1/routine-balance.controller';
import { RoutineService } from '@api/routine/v1/routine.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const familyId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = { balance: jest.fn() };
let controller: RoutineBalanceController;

beforeEach(async () => {
  jest.clearAllMocks();
  service.balance.mockResolvedValue(result);

  const module = await Test.createTestingModule({
    controllers: [RoutineBalanceController],
    providers: [{ provide: RoutineService, useValue: service }],
  }).compile();

  controller = module.get(RoutineBalanceController);
});

describe('RoutineBalanceController', () => {
  it('SHOULD read the balance with the validated query (week optional)', async () => {
    expect(await controller.balance(request, { familyId })).toBe(result);
    await controller.balance(request, { familyId, week: '2026-12-21' });

    expect(service.balance).toHaveBeenNthCalledWith(1, userId, { familyId });
    expect(service.balance).toHaveBeenNthCalledWith(2, userId, { familyId, week: '2026-12-21' });
  });

  it('SHOULD refuse a missing or non-uuid familyId AND a malformed week with 400', async () => {
    await expect(controller.balance(request, {})).rejects.toThrow(ValidationError);
    await expect(controller.balance(request, { familyId: 'nope' })).rejects.toThrow(
      ValidationError,
    );
    await expect(controller.balance(request, { familyId, week: '21/12' })).rejects.toThrow(
      ValidationError,
    );
    expect(service.balance).not.toHaveBeenCalled();
  });

  it('SHOULD register GET routines/balance with no-cache validation', () => {
    expect(Reflect.getMetadata('path', RoutineBalanceController)).toBe('routines');
    expect(Reflect.getMetadata('path', RoutineBalanceController.prototype.balance)).toBe('balance');
    expect(Reflect.getMetadata('__headers__', RoutineBalanceController.prototype.balance)).toEqual([
      { name: 'Cache-Control', value: 'private, no-cache' },
    ]);
  });
});
