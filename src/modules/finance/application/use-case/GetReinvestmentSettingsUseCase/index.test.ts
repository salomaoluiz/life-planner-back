import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetReinvestmentSettingsUseCase } from './index';
import { mocks, setup } from './index.mocks';

it('SHOULD return the stored settings with the current-month preview rounded up (FR 10)', async () => {
  const result = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    month: '2026-12',
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  expect(mocks.settingsRepository.findSettings).toHaveBeenCalledWith({
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });
  expect(mocks.totalsSource.getTotals).toHaveBeenCalledWith({
    months: ['2026-12'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });
  expect(result).toEqual({
    accountId: 'account-1',
    categoryId: 'category-1',
    enabled: true,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    preview: { amountCents: 30000, missingFxCount: 1, month: '2026-12', receivedCents: 28000 },
  });
});

it('SHOULD answer the off defaults WHEN the owner has no settings row', async () => {
  mocks.settingsRepository.findSettings.mockResolvedValue(undefined);
  mocks.totalsSource.getTotals.mockResolvedValue([]);

  const result = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    month: '2026-12',
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  expect(result).toMatchObject({
    accountId: null,
    categoryId: null,
    enabled: false,
    preview: { amountCents: 0, missingFxCount: 0, receivedCents: 0 },
  });
});

it('SHOULD read an archived family (read-only) with its settings', async () => {
  mocks.settingsRepository.findSettings.mockResolvedValue(undefined);

  const result = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    month: '2026-12',
    owner: OwnerType.FAMILY,
    ownerId: 'family-1',
  });

  expect(result.owner).toBe(OwnerType.FAMILY);
  expect(mocks.totalsSource.getTotals).toHaveBeenCalledWith({
    months: ['2026-12'],
    owner: OwnerType.FAMILY,
    ownerId: 'family-1',
  });
});

it('SHOULD answer 403 WHEN the owner is not readable', async () => {
  await expect(
    setup.execute({
      accessibleOwners: [mocks.personal],
      month: '2026-12',
      owner: OwnerType.FAMILY,
      ownerId: 'other-family',
    }),
  ).rejects.toBeInstanceOf(ForbiddenException);
  expect(mocks.settingsRepository.findSettings).not.toHaveBeenCalled();
});

it('SHOULD preview zero WHEN no totals source is bound (tests/standalone)', async () => {
  const local = await Test.createTestingModule({
    providers: [
      GetReinvestmentSettingsUseCase,
      { provide: 'IReinvestmentSettingsRepository', useValue: mocks.settingsRepository },
    ],
  }).compile();
  const useCase = local.get(GetReinvestmentSettingsUseCase);

  const result = await useCase.execute({
    accessibleOwners: mocks.accessibleOwners,
    month: '2026-12',
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  expect(result.preview).toEqual({
    amountCents: 0,
    missingFxCount: 0,
    month: '2026-12',
    receivedCents: 0,
  });
});
