import { ForbiddenException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './reinvestment-settings.service.mocks';

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-17T12:00:00.000Z'));
});
afterEach(() => jest.useRealTimers());

describe('get', () => {
  it('SHOULD resolve the personal owner by default AND pass the São Paulo month', async () => {
    const result = await setup.get(mocks.userId);

    expect(mocks.getReinvestmentSettingsUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: mocks.userId },
        { archived: true, owner: OwnerType.FAMILY, ownerId: mocks.familyId },
      ],
      month: '2026-12',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
    });
    expect(result).toEqual(mocks.view);
  });

  it('SHOULD resolve a family owner INCLUDING an archived family (read only)', async () => {
    await setup.get(mocks.userId, mocks.familyId);

    expect(mocks.getReinvestmentSettingsUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ owner: OwnerType.FAMILY, ownerId: mocks.familyId }),
    );
  });

  it('SHOULD answer 403 for an owner the caller cannot read', async () => {
    await expect(setup.get(mocks.userId, 'other-family')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(mocks.getReinvestmentSettingsUseCase.execute).not.toHaveBeenCalled();
  });
});

describe('set', () => {
  const body = {
    accountId: 'account-1',
    categoryId: 'category-1',
    enabled: true,
  };

  it('SHOULD upsert AND recalculate the current month WHEN turning reinvestment on, in ONE transaction', async () => {
    const result = await setup.set(mocks.userId, undefined, body);

    expect(mocks.runInTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.setReinvestmentSettingsUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: mocks.userId },
        { archived: true, owner: OwnerType.FAMILY, ownerId: mocks.familyId },
      ],
      accountId: 'account-1',
      categoryId: 'category-1',
      enabled: true,
      month: '2026-12',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      userId: mocks.userId,
    });
    expect(mocks.getNotificationLocaleUseCase.execute).toHaveBeenCalledWith({
      userId: mocks.userId,
    });
    expect(mocks.syncReinvestmentUseCase.execute).toHaveBeenCalledWith({
      locale: 'en-US',
      missingFxCount: 1,
      month: '2026-12',
      owner: OwnerType.USER,
      ownerId: mocks.userId,
      totalCents: 28000,
    });
    expect(result).not.toHaveProperty('becameEnabled');
    expect(result).toEqual(mocks.view);
  });

  it('SHOULD NOT calculate WHEN it was already on', async () => {
    mocks.setReinvestmentSettingsUseCase.execute.mockResolvedValue({
      ...mocks.view,
      becameEnabled: false,
    });

    await setup.set(mocks.userId, undefined, body);

    expect(mocks.getNotificationLocaleUseCase.execute).not.toHaveBeenCalled();
    expect(mocks.syncReinvestmentUseCase.execute).not.toHaveBeenCalled();
  });

  it('SHOULD NOT calculate WHEN turning it off', async () => {
    mocks.setReinvestmentSettingsUseCase.execute.mockResolvedValue({
      ...mocks.view,
      becameEnabled: false,
      enabled: false,
    });

    const result = await setup.set(mocks.userId, undefined, { enabled: false });

    expect(result.enabled).toBe(false);
    expect(mocks.syncReinvestmentUseCase.execute).not.toHaveBeenCalled();
  });

  it('SHOULD answer 403 for an owner the caller cannot read', async () => {
    await expect(setup.set(mocks.userId, 'other-family', body)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(mocks.runInTransaction).not.toHaveBeenCalled();
  });
});
