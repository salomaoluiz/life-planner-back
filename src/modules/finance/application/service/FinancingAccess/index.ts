import { NotFoundException } from '@nestjs/common';

import { financingError } from '@finance/application/service/FinancingRules';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { belongsToOwner, isVisibleTo } from '@finance/domain/entity/CategoryScope';
import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { AccountStatus, TransactionType } from '@finance/domain/enum';
import {
  IFinanceAccountRepository,
  IFinanceCategoryRepository,
  IFinanceFinancingRepository,
} from '@finance/domain/repository';

// Spec 167 §4: a financing the caller can read (404 otherwise); `writable` also refuses an archived family (422).
export async function loadFinancing(
  repository: IFinanceFinancingRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
  writable: boolean,
): Promise<FinancingEntity> {
  const financing = await repository.findFinancingById(id);

  if (!financing || !hasOwnerAccess(accessibleOwners, financing)) {
    throw new NotFoundException('Financing not found');
  }
  if (writable) {
    ensureOwnerWritable(accessibleOwners, financing);
  }

  return financing;
}
// Spec 167 §4: the paying account and the category belong to the owner; the account is active and in BRL; the
// category is an active expense category.
export async function assertFinancingTargets(
  repositories: {
    accounts: IFinanceAccountRepository;
    categories: IFinanceCategoryRepository;
  },
  params: {
    accessibleOwners: OwnerAccess[];
    accountId: string;
    categoryId: string;
    owner: OwnerAccess['owner'];
    ownerId: string;
  },
): Promise<void> {
  const target = { owner: params.owner, ownerId: params.ownerId };
  const [account, category] = await Promise.all([
    repositories.accounts.findAccountById(params.accountId),
    repositories.categories.findCategoryById(params.categoryId),
  ]);

  if (
    !account ||
    !hasOwnerAccess(params.accessibleOwners, account) ||
    account.owner !== target.owner ||
    account.ownerId !== target.ownerId ||
    account.status !== AccountStatus.ACTIVE ||
    account.currency !== 'BRL'
  ) {
    throw financingError(
      'FINANCING_ACCOUNT_INVALID',
      'The account must be an active BRL account of the same owner',
    );
  }
  if (
    !category ||
    !isVisibleTo(category, params.accessibleOwners) ||
    !belongsToOwner(category, target) ||
    category.status !== AccountStatus.ACTIVE ||
    category.type !== TransactionType.EXPENSE
  ) {
    throw financingError(
      'FINANCING_CATEGORY_INVALID',
      'The category must be an active expense category of the same owner',
    );
  }
}
