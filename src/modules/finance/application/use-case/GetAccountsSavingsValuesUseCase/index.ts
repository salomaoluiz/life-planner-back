import { Inject } from '@nestjs/common';

import { AccountStatus } from '@finance/domain/enum';
import { IFinanceAccountRepository } from '@finance/domain/repository';
import { addDays } from '@finance/domain/service/RecurrenceSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface AccountSavingsValue {
  archived: boolean;
  // Native currency cents of the account: end-of-day balance of each asked date (paid ledger, never projections).
  balances: Record<string, number>;
  currency: string;
  id: string;
  // What came into the account in the inflow period (native currency cents).
  inflow: number;
  name: string;
  type: string;
}
export interface GetAccountsSavingsValuesInput {
  accountIds: string[];
  // Past days (or today) the balance is asked for, `YYYY-MM-DD`.
  dates: string[];
  // The period of the inflows (inclusive), or null when the caller does not need them.
  inflows: { from: string; to: string } | null;
  today: string;
}

// Spec 161 FR 8, 12, 13: the figures of the source accounts of a goal in ONE read of the accounts, ONE grouped read of
// the paid rows after the earliest asked date and ONE grouped read of the inflows. The balance of a past day is the
// paid ledger minus the paid rows dated after it (spec 035 daily balance logic).
export class GetAccountsSavingsValuesUseCase implements UseCaseWithParams<
  GetAccountsSavingsValuesInput,
  AccountSavingsValue[]
> {
  constructor(
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
  ) {}

  async execute(params: GetAccountsSavingsValuesInput): Promise<AccountSavingsValue[]> {
    const ids = [...new Set(params.accountIds)];

    if (ids.length === 0) {
      return [];
    }

    const past = params.dates.filter((date) => date < params.today);
    const earliest = past.length > 0 ? [...past].sort()[0] : null;
    const [accounts, paidAfter, inflows] = await Promise.all([
      this.accountRepository.findAccountsByIds(ids),
      earliest
        ? this.accountRepository.findPaidSumsFrom({
            accountIds: ids,
            from: addDays(earliest, 1),
          })
        : Promise.resolve([]),
      params.inflows
        ? this.accountRepository.findPaidInflows({ accountIds: ids, ...params.inflows })
        : Promise.resolve([]),
    ]);
    const inflowOf = new Map(inflows.map((row) => [row.accountId, row.amount]));

    return accounts.map((account) => {
      const rows = paidAfter.filter((row) => row.accountId === account.id);
      const balances: Record<string, number> = {};

      for (const date of params.dates) {
        balances[date] =
          date >= params.today
            ? account.ledgerBalance
            : account.ledgerBalance -
              rows.filter((row) => row.date > date).reduce((sum, row) => sum + row.amount, 0);
      }

      return {
        archived: account.status !== AccountStatus.ACTIVE,
        balances,
        currency: account.currency,
        id: account.id,
        inflow: inflowOf.get(account.id) ?? 0,
        name: account.name,
        type: account.type,
      };
    });
  }
}
