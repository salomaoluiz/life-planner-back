import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ReinvestmentSettingsMapper } from './index';

it('SHOULD map a settings row to its entity', () => {
  const updatedAt = new Date('2026-12-01T10:00:00.000Z');
  const entity = ReinvestmentSettingsMapper.toDomain({
    account_id: 'account-1',
    category_id: 'category-1',
    enabled: true,
    owner: 'FAMILY',
    owner_id: 'family-1',
    updated_at: updatedAt,
  });

  expect(entity).toMatchObject({
    accountId: 'account-1',
    categoryId: 'category-1',
    enabled: true,
    owner: OwnerType.FAMILY,
    ownerId: 'family-1',
    updatedAt,
  });
});

it('SHOULD map the nullable defaults of a disabled settings row', () => {
  const entity = ReinvestmentSettingsMapper.toDomain({
    account_id: null,
    category_id: null,
    enabled: false,
    owner: 'USER',
    owner_id: 'user-1',
    updated_at: new Date(0),
  });

  expect(entity.accountId).toBeNull();
  expect(entity.categoryId).toBeNull();
  expect(entity.enabled).toBe(false);
  expect(entity.owner).toBe(OwnerType.USER);
});
