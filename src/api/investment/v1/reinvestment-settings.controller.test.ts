import { PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';

import { ValidationError } from '@shared/domain/error/ValidationError';

import { ReinvestmentSettingsController } from './reinvestment-settings.controller';
import { mocks, setup } from './reinvestment-settings.controller.mocks';

it('SHOULD be served at /investments/reinvestment-settings under URI version 1', () => {
  expect(Reflect.getMetadata(PATH_METADATA, ReinvestmentSettingsController)).toBe(
    'investments/reinvestment-settings',
  );
  expect(Reflect.getMetadata(VERSION_METADATA, ReinvestmentSettingsController)).toBe('1');
});

describe('get', () => {
  it('SHOULD forward the JWT user and the optional owner, defaulting to none', async () => {
    const result = await setup.get(mocks.request, {});

    expect(mocks.service.get).toHaveBeenCalledWith(mocks.userId, undefined);
    expect(result).toEqual(mocks.output);

    await setup.get(mocks.request, { ownerId: mocks.familyId });
    expect(mocks.service.get).toHaveBeenLastCalledWith(mocks.userId, mocks.familyId);
  });

  it('SHOULD throw ValidationError WHEN the ownerId is not a uuid', async () => {
    await expect(setup.get(mocks.request, { ownerId: 'abc' })).rejects.toThrow(ValidationError);
    expect(mocks.service.get).not.toHaveBeenCalled();
  });
});

describe('set', () => {
  it('SHOULD validate the body and query AND call the service', async () => {
    const result = await setup.set(
      mocks.request,
      { ownerId: mocks.familyId },
      { accountId: null, categoryId: '2c6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d', enabled: true },
    );

    expect(mocks.service.set).toHaveBeenCalledWith(mocks.userId, mocks.familyId, {
      accountId: null,
      categoryId: '2c6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d',
      enabled: true,
    });
    expect(result).toEqual(mocks.output);
  });

  it('SHOULD reject an unknown body field OR a missing enabled', async () => {
    await expect(setup.set(mocks.request, {}, { enabled: true, extra: 1 })).rejects.toThrow(
      ValidationError,
    );
    await expect(setup.set(mocks.request, {}, {})).rejects.toThrow(ValidationError);
    expect(mocks.service.set).not.toHaveBeenCalled();
  });
});
