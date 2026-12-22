import AccountEntity from '@finance/domain/entity/AccountEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { AccountStatus, AccountType } from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { UnpaidSums } from '@finance/domain/service/AccountBalance';
import { DatedAmount } from '@finance/domain/service/DailyBalance';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type IFinanceAccountRepository = {
  createAccount(params: CreateAccountRepositoryParams): Promise<AccountEntity>;
  deleteAccount(id: string): Promise<void>;
  existsByOwner(access: OwnerAccess): Promise<boolean>;
  findAccountById(id: string): Promise<AccountEntity | undefined>;
  findAccounts(owners: OwnerAccess[]): Promise<AccountEntity[]>;
  findAccountsByIds(ids: string[]): Promise<AccountEntity[]>;
  // Spec 161 FR 12: ONE grouped query: what came into each account (paid INCOME rows, adjustments out) between two days.
  findPaidInflows(
    params: FindPaidInflowsRepositoryParams,
  ): Promise<{ accountId: string; amount: number }[]>;
  // Spec 168 FR 7: ONE grouped query: the paid transfer-in rows between two days per destination account and per
  // origin account (null when the origin was deleted), so a goal can leave out the transfers from its own sources.
  findPaidTransferInflows(
    params: FindPaidInflowsRepositoryParams,
  ): Promise<{ accountId: string; amount: number; fromAccountId: null | string }[]>;
  // ONE grouped query: signed PAID rows dated `from` or later, per account and day.
  findPaidSumsFrom(params: FindPaidSumsFromRepositoryParams): Promise<DatedAmount[]>;
  // ONE grouped query over the unpaid rows dated up to the end of `today`'s month; accounts without such rows are not returned.
  findUnpaidSums(params: FindUnpaidSumsRepositoryParams): Promise<UnpaidSums[]>;
  // ONE grouped query: signed UNPAID rows dated up to `to`, per account and day.
  findUnpaidSumsUntil(params: FindUnpaidSumsUntilRepositoryParams): Promise<DatedAmount[]>;
  updateAccount(params: UpdateAccountRepositoryParams): Promise<AccountEntity>;
};

interface CreateAccountRepositoryParams {
  currency: CurrencyCode;
  icon: string;
  // The new account starts with ledger == initial (no transactions yet).
  initialBalance: number;
  name: string;
  owner: OwnerType;
  ownerId: string;
  status: AccountStatus;
  type: AccountType;
}
interface FindPaidInflowsRepositoryParams {
  accountIds: string[];
  // `YYYY-MM-DD`, inclusive
  from: string;
  to: string;
}
interface FindPaidSumsFromRepositoryParams {
  accountIds: string[];
  // `YYYY-MM-DD`
  from: string;
}
interface FindUnpaidSumsRepositoryParams {
  accountIds: string[];
  // `YYYY-MM-DD`
  today: string;
}
interface FindUnpaidSumsUntilRepositoryParams {
  accountIds: string[];
  // `YYYY-MM-DD`
  to: string;
}
interface UpdateAccountRepositoryParams {
  archivedAt?: Date | null;
  // Archiving: the favorites of every user pointing to this account go away in the same database transaction (spec 094 FR 4).
  clearFavorites?: boolean;
  icon?: string;
  id: string;
  name?: string;
  status?: AccountStatus;
  type?: AccountType;
}

export {
  CreateAccountRepositoryParams,
  FindPaidInflowsRepositoryParams,
  FindPaidSumsFromRepositoryParams,
  FindUnpaidSumsRepositoryParams,
  FindUnpaidSumsUntilRepositoryParams,
  UpdateAccountRepositoryParams,
};
