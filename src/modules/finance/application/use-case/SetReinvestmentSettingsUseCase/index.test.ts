import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';

import { SYSTEM_CATEGORY_IDS } from '@finance/domain/entity/SystemCategory';
import { AccountStatus, SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

function codeOf(error: unknown): Record<string, unknown> {
  return (error as UnprocessableEntityException).getResponse() as Record<string, unknown>;
}

it('SHOULD upsert the settings, return the preview AND mark becameEnabled on the off -> on transition', async () => {
  const result = await setup.execute(mocks.input());

  expect(mocks.settingsRepository.upsertSettings).toHaveBeenCalledWith({
    accountId: 'account-1',
    categoryId: 'category-1',
    enabled: true,
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });
  expect(result).toMatchObject({
    accountId: 'account-1',
    becameEnabled: true,
    categoryId: 'category-1',
    enabled: true,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    preview: { amountCents: 30000, missingFxCount: 0, month: '2026-12', receivedCents: 28000 },
  });
});

it('SHOULD not mark becameEnabled WHEN it was already on, OR when turning off', async () => {
  mocks.settingsRepository.findSettings.mockResolvedValue(mocks.settings);
  expect((await setup.execute(mocks.input())).becameEnabled).toBe(false);

  mocks.settingsRepository.upsertSettings.mockResolvedValue(mocks.settingsOff);
  expect((await setup.execute(mocks.input({ enabled: false }))).becameEnabled).toBe(false);
});

it('SHOULD clear the defaults WHEN category and account are omitted or null (PUT replaces)', async () => {
  await setup.execute(mocks.input({ accountId: undefined, categoryId: null }));

  expect(mocks.settingsRepository.upsertSettings).toHaveBeenCalledWith(
    expect.objectContaining({ accountId: null, categoryId: null }),
  );
  expect(mocks.categoryRepository.findCategoryById).not.toHaveBeenCalled();
  expect(mocks.accountRepository.findAccountById).not.toHaveBeenCalled();
});

it('SHOULD answer 403 WHEN the owner is not readable', async () => {
  await expect(
    setup.execute(mocks.input({ owner: OwnerType.FAMILY, ownerId: 'other-family' })),
  ).rejects.toBeInstanceOf(ForbiddenException);
  expect(mocks.settingsRepository.upsertSettings).not.toHaveBeenCalled();
});

it('SHOULD answer 422 WHEN the owner is an archived family', async () => {
  await expect(
    setup.execute(mocks.input({ owner: OwnerType.FAMILY, ownerId: mocks.archivedFamily.ownerId })),
  ).rejects.toMatchObject({ message: 'Family is archived', status: 422 });
  expect(mocks.settingsRepository.upsertSettings).not.toHaveBeenCalled();
});

describe('INVALID_CATEGORY (FR 10)', () => {
  it.each([
    ['missing', null],
    [
      'archived',
      {
        ...mocks.categoryMock,
        scopes: mocks.categoryMock.scopes,
        status: AccountStatus.ARCHIVED,
      },
    ],
    [
      'income',
      { ...mocks.categoryMock, scopes: mocks.categoryMock.scopes, type: TransactionType.INCOME },
    ],
    [
      'other owner',
      { ...mocks.categoryMock, scopes: [{ owner: OwnerType.FAMILY, ownerId: 'family-1' }] },
    ],
  ])('SHOULD answer 422 INVALID_CATEGORY for a %s category', async (_name, category) => {
    mocks.categoryRepository.findCategoryById.mockResolvedValue(category);

    const error = await setup.execute(mocks.input()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(codeOf(error)).toMatchObject({ code: 'INVALID_CATEGORY', statusCode: 422 });
    expect(mocks.settingsRepository.upsertSettings).not.toHaveBeenCalled();
  });

  it('SHOULD reject a system category id', async () => {
    const error = await setup
      .execute(
        mocks.input({ categoryId: SYSTEM_CATEGORY_IDS[SystemCategoryKey.BALANCE_ADJUSTMENT] }),
      )
      .catch((caught: unknown) => caught);

    expect(codeOf(error)).toMatchObject({ code: 'INVALID_CATEGORY' });
  });
});

describe('INVALID_ACCOUNT (FR 10)', () => {
  it.each([
    ['missing', null],
    ['archived', { ...mocks.accountMock, status: AccountStatus.ARCHIVED }],
    ['other owner', { ...mocks.accountMock, owner: OwnerType.FAMILY, ownerId: 'family-1' }],
  ])('SHOULD answer 422 INVALID_ACCOUNT for a %s account', async (_name, account) => {
    mocks.accountRepository.findAccountById.mockResolvedValue(account);

    const error = await setup.execute(mocks.input()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(codeOf(error)).toMatchObject({ code: 'INVALID_ACCOUNT', statusCode: 422 });
    expect(mocks.settingsRepository.upsertSettings).not.toHaveBeenCalled();
  });
});
