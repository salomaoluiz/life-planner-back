import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { SettlementAccount } from '@finance/domain/entity/SettlementRow';
import { IFinanceSettlementRepository } from '@finance/domain/repository';

// Spec 160 FR 8 and section 4: an active account the caller can write, in the settlement currency.
export async function loadWritableAccount(
  repository: IFinanceSettlementRepository,
  accessibleOwners: OwnerAccess[],
  accountId: string,
  currency: string,
): Promise<SettlementAccount> {
  const account = await repository.findAccount(accountId);

  if (!account) {
    throw new NotFoundException('Account not found');
  }
  if (!hasOwnerAccess(accessibleOwners, account)) {
    throw new ForbiddenException('Account not writable');
  }

  ensureOwnerWritable(accessibleOwners, account);

  if (account.archived) {
    throw new UnprocessableEntityException('Account is archived');
  }
  if (account.currency !== currency) {
    throw new UnprocessableEntityException({
      code: 'SETTLEMENT_ACCOUNT_CURRENCY',
      message: 'The account currency differs from the settlement currency',
    });
  }

  return account;
}
