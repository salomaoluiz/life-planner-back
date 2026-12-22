import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { buildFinancing } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { assertFinancingTargets, loadFinancing } from './index';
import { account, category, owners, repositories, resetRepositories } from './index.mocks';

beforeEach(resetRepositories);

describe('loadFinancing', () => {
  it('SHOULD return a readable financing AND 404 when missing or of another owner', async () => {
    await expect(
      loadFinancing(repositories.financing as never, owners, 'financing-1', true),
    ).resolves.toMatchObject({ id: 'financing-1' });

    repositories.financing.findFinancingById.mockResolvedValue(undefined);
    await expect(
      loadFinancing(repositories.financing as never, owners, 'x', false),
    ).rejects.toBeInstanceOf(NotFoundException);

    repositories.financing.findFinancingById.mockResolvedValue(
      buildFinancing({ ownerId: 'other' }),
    );
    await expect(
      loadFinancing(repositories.financing as never, owners, 'x', false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD refuse a write on an archived family (422) but allow the read', async () => {
    const archived = [{ ...owners[0], archived: true }];

    await expect(
      loadFinancing(repositories.financing as never, archived, 'financing-1', true),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      loadFinancing(repositories.financing as never, archived, 'financing-1', false),
    ).resolves.toBeDefined();
  });
});

describe('assertFinancingTargets', () => {
  async function run() {
    return assertFinancingTargets(
      { accounts: repositories.accounts as never, categories: repositories.categories as never },
      {
        accessibleOwners: owners,
        accountId: 'account-1',
        categoryId: 'category-1',
        owner: owners[0].owner,
        ownerId: 'user-1',
      },
    );
  }

  it('SHOULD accept an active BRL account and an active expense category of the owner', async () => {
    await expect(run()).resolves.toBeUndefined();
  });

  it.each([
    ['another owner', { ...account, ownerId: 'other' }],
    ['an archived account', { ...account, status: 'ARCHIVED' }],
    ['a USD account', { ...account, currency: 'USD' }],
  ])('SHOULD answer FINANCING_ACCOUNT_INVALID for %s', async (_name, value) => {
    repositories.accounts.findAccountById.mockResolvedValue(value);

    await expect(run()).rejects.toMatchObject({ response: { code: 'FINANCING_ACCOUNT_INVALID' } });
  });

  it.each([
    ['a missing category', undefined],
    ['an income category', { ...category, type: 'INCOME' }],
    ['an archived category', { ...category, status: 'ARCHIVED' }],
    ['a category of another scope', { ...category, scopes: [{ owner: 'USER', ownerId: 'other' }] }],
  ])('SHOULD answer FINANCING_CATEGORY_INVALID for %s', async (_name, value) => {
    repositories.categories.findCategoryById.mockResolvedValue(value);

    await expect(run()).rejects.toMatchObject({ response: { code: 'FINANCING_CATEGORY_INVALID' } });
  });
});
