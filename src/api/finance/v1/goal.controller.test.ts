import { PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ValidationError } from '@shared/domain/error/ValidationError';

import { GoalController } from './goal.controller';
import { mocks, setup } from './goal.controller.mocks';

const form = {
  deadlineMonth: '2027-06',
  name: 'Printer',
  owner: OwnerType.USER,
  ownerId: mocks.userId,
  sources: [
    { accountId: '3e6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d', cap: null, kind: 'ACCOUNT' as const },
  ],
  target: 300000,
};

it('SHOULD be served at /finance/goals under URI version 1', () => {
  expect(Reflect.getMetadata(PATH_METADATA, GoalController)).toBe('finance/goals');
  expect(Reflect.getMetadata(VERSION_METADATA, GoalController)).toBe('1');
});

describe('reads', () => {
  it('SHOULD list with the owners AND the status, without a client day', async () => {
    await expect(
      setup.findAll(mocks.request, { ownerId: mocks.userId, status: 'ARCHIVED' }),
    ).resolves.toBe(mocks.result);

    expect(mocks.service.findAll).toHaveBeenCalledWith(mocks.userId, {
      ownerIds: [mocks.userId],
      status: 'ARCHIVED',
    });
  });

  it('SHOULD refuse an unknown status AND a bad owner id', async () => {
    await expect(setup.findAll(mocks.request, { status: 'NOPE' })).rejects.toThrow(ValidationError);
    await expect(setup.findAll(mocks.request, { ownerId: 'abc' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read one goal', async () => {
    await setup.findById(mocks.request, mocks.id);

    expect(mocks.service.findById).toHaveBeenCalledWith(mocks.userId, mocks.id);
  });
});

describe('writes', () => {
  it('SHOULD create, preview with an optional goal id, update and delete', async () => {
    await setup.create(mocks.request, form);
    await setup.preview(mocks.request, { ...form, goalId: mocks.id });
    await setup.update(mocks.request, mocks.id, { archived: true });
    await setup.delete(mocks.request, mocks.id);

    expect(mocks.service.create).toHaveBeenCalledWith(mocks.userId, form);
    expect(mocks.service.preview).toHaveBeenCalledWith(mocks.userId, { ...form, goalId: mocks.id });
    expect(mocks.service.update).toHaveBeenCalledWith(mocks.userId, mocks.id, { archived: true });
    expect(mocks.service.delete).toHaveBeenCalledWith(mocks.userId, mocks.id);
  });

  it.each([
    ['a target above R$ 100.000.000,00', { target: 10000000001 }],
    ['an item day of 0', { itemDay: 0 }],
    ['an unknown field', { extra: true }],
    ['a deadline that is not a month', { deadlineMonth: '2027-6' }],
    ['more than 10 sources', { sources: Array.from({ length: 11 }, () => form.sources[0]) }],
  ])('SHOULD refuse %s', async (_name, override) => {
    await expect(setup.create(mocks.request, { ...form, ...override } as never)).rejects.toThrow(
      ValidationError,
    );
  });
});
