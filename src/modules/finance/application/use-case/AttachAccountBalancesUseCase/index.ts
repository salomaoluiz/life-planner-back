import { Inject } from '@nestjs/common';

import {
  AttachAccountBalancesInput,
  AttachAccountBalancesSchema,
} from '@finance/application/dto/AttachAccountBalances';
import { IFinanceAccountRepository } from '@finance/domain/repository';
import {
  AccountWithBalances,
  endOfMonth,
  InboxAccountSums,
  withBalances,
} from '@finance/domain/service/AccountBalance';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Current and end-of-month balances of the given accounts: ONE grouped query over the unpaid rows
// due up to the end of the month, never the history (the stored ledger already holds the paid ones).
export class AttachAccountBalancesUseCase implements UseCaseWithParams<
  AttachAccountBalancesInput,
  AccountWithBalances[]
> {
  constructor(
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
  ) {}

  async execute(params: AttachAccountBalancesInput): Promise<AccountWithBalances[]> {
    const input = validate(AttachAccountBalancesSchema, params);

    if (input.accounts.length === 0) {
      return [];
    }

    const unpaid = await this.accountRepository.findUnpaidSums({
      accountIds: input.accounts.map((account) => account.id),
      today: input.today,
    });
    const sumsByAccount = new Map(unpaid.map((sums) => [sums.accountId, sums]));

    const inboxByAccount = new Map<string, InboxAccountSums>();
    const monthEnd = endOfMonth(input.today);

    // Spec 166 FR 5: open items of the account due up to the end of the month (a past date counts today).
    for (const item of input.inbox ?? []) {
      if (item.accountId && item.effectiveDate <= monthEnd) {
        const current = inboxByAccount.get(item.accountId) ?? { amount: 0, count: 0 };

        inboxByAccount.set(item.accountId, {
          amount: current.amount + item.signed,
          count: current.count + 1,
        });
      }
      // Spec 168 FR 21: an open TRANSFER item also raises the account it goes into.
      if (item.toAccountId && item.effectiveDate <= monthEnd) {
        const current = inboxByAccount.get(item.toAccountId) ?? { amount: 0, count: 0 };

        inboxByAccount.set(item.toAccountId, {
          amount: current.amount + item.amount,
          count: current.count + 1,
        });
      }
    }

    return input.accounts.map((account) =>
      withBalances(account, sumsByAccount.get(account.id), inboxByAccount.get(account.id)),
    );
  }
}
